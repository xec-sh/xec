#define _GNU_SOURCE
#include <dirent.h>
#include <errno.h>
#include <fcntl.h>
#include <inttypes.h>
#include <limits.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <sys/syscall.h>
#include <unistd.h>

/* Linux openat2 ABI. Older kernels fail closed. No candidate code is loaded. */
struct open_how_v0 { uint64_t flags, mode, resolve; };
enum { NO_XDEV = 1, NO_MAGICLINKS = 2, BENEATH = 8 };
enum { MANIFEST, CONTENT, IDENTITY };
extern void hash_start(unsigned);
extern void hash_add(unsigned, const void *, size_t);
extern void hash_finish(unsigned, char[65]);

#define REQUIRE(test) do { if (!(test)) exit(1); } while (0)
#define MAX_ENTRIES 1000000u
#define MAX_BYTES UINT64_C(9007199254740991)

static int root;
static unsigned entries, scheduled;
static uint64_t bytes;
static char path[PATH_MAX];

static int child(int dir, const char *name, unsigned flags) {
    const struct open_how_v0 how = {flags | O_CLOEXEC, 0, NO_XDEV | NO_MAGICLINKS | BENEATH};
    int fd = (int)syscall(SYS_openat2, dir, name, &how, sizeof how);
    REQUIRE(fd >= 0);
    return fd;
}

static bool trusted(const struct stat *s) {
    return !s->st_uid && !s->st_gid && !(s->st_mode & 07000) &&
        (S_ISLNK(s->st_mode) ? (s->st_mode & 0777) == 0777 : !(s->st_mode & 0022));
}

static void same(const struct stat *a, const struct stat *b) {
    REQUIRE(a->st_dev == b->st_dev && a->st_ino == b->st_ino &&
        a->st_mode == b->st_mode && a->st_uid == b->st_uid && a->st_gid == b->st_gid &&
        a->st_nlink == b->st_nlink && a->st_size == b->st_size &&
        a->st_mtim.tv_sec == b->st_mtim.tv_sec && a->st_mtim.tv_nsec == b->st_mtim.tv_nsec &&
        a->st_ctim.tv_sec == b->st_ctim.tv_sec && a->st_ctim.tv_nsec == b->st_ctim.tv_nsec);
}

/* Walk from /, including the parent chain. Mounts are allowed before the
   candidate root. The tree itself must stay on a single mount. */
static int open_root(const char *absolute) {
    REQUIRE(absolute[0] == '/' && absolute[1] && strlen(absolute) < PATH_MAX);
    char local[PATH_MAX];
    strcpy(local, absolute + 1);
    int fd = open("/", O_RDONLY | O_DIRECTORY | O_CLOEXEC);
    struct stat s;
    REQUIRE(fd >= 0 && !fstat(fd, &s) && trusted(&s));
    char *tail = local, *name;
    while ((name = strsep(&tail, "/"))) {
        REQUIRE(name[0] && strcmp(name, ".") && strcmp(name, ".."));
        int next = openat(fd, name, O_RDONLY | O_DIRECTORY | O_CLOEXEC | O_NOFOLLOW);
        REQUIRE(next >= 0 && !fstat(next, &s) && trusted(&s) && !close(fd));
        fd = next;
    }
    return fd;
}

static void field(const char *value) {
    hash_add(MANIFEST, value, strlen(value) + 1);
}

/* The public hash is portable. A second, local hash also binds both passes
   to the exact inode, change time and mode of every item. */
static void record(const struct stat *s, const char *kind) {
    char mode[8];
    snprintf(mode, sizeof mode, "%o", (unsigned)s->st_mode & 0777);
    field(kind); field(path); field(mode); field("0"); field("0");
    const uint64_t identity[] = {s->st_dev, s->st_ino, s->st_nlink, s->st_mode,
        s->st_size, s->st_mtim.tv_sec, s->st_mtim.tv_nsec, s->st_ctim.tv_sec, s->st_ctim.tv_nsec};
    hash_add(IDENTITY, identity, sizeof identity);
}

static void file_hash(int fd, const struct stat *s) {
    REQUIRE(s->st_size >= 0 && (uint64_t)s->st_size <= MAX_BYTES - bytes);
    bytes += s->st_size;
    char size[32], digest[65];
    snprintf(size, sizeof size, "%" PRIu64, (uint64_t)s->st_size);
    field(size);
    hash_start(CONTENT);
    static unsigned char data[65536];
    off_t total = 0;
    for (;;) {
        ssize_t n = read(fd, data, sizeof data);
        if (n < 0 && errno == EINTR) continue;
        REQUIRE(n >= 0 && n <= s->st_size - total);
        if (!n) break;
        total += n;
        hash_add(CONTENT, data, (size_t)n);
    }
    REQUIRE(total == s->st_size);
    hash_finish(CONTENT, digest);
    field(digest);
}

static int order(const void *x, const void *y) {
    return strcmp(*(char *const *)x, *(char *const *)y);
}

static void walk(int fd, const struct stat *before, unsigned depth);

static void directory(int fd, unsigned depth) {
    size_t prefix = strlen(path), count = 0, capacity = 0;
    char **names = NULL;
    DIR *dir = fdopendir(dup(fd));
    REQUIRE(dir);
    for (;;) {
        errno = 0;
        struct dirent *e = readdir(dir);
        if (!e) { REQUIRE(!errno); break; }
        if (!strcmp(e->d_name, ".") || !strcmp(e->d_name, "..")) continue;
        REQUIRE(++scheduled <= MAX_ENTRIES && depth < 128);
        if (count == capacity) {
            capacity = capacity ? capacity * 2 : 16;
            names = realloc(names, capacity * sizeof *names);
            REQUIRE(names);
        }
        names[count] = strdup(e->d_name);
        REQUIRE(names[count]);
        count++;
    }
    REQUIRE(!closedir(dir));
    if (count) qsort(names, count, sizeof *names, order);
    for (size_t i = 0; i < count; i++) {
        char *name = names[i];
        REQUIRE(i + 1 == count || strcmp(name, names[i + 1]));
        size_t start = prefix;
        if (start) path[start++] = '/';
        REQUIRE(start + strlen(name) < sizeof path);
        strcpy(path + start, name);

        /* Pin and classify the entry without opening a device or a pipe. */
        int pin = child(fd, name, O_PATH | O_NOFOLLOW);
        struct stat s, other;
        REQUIRE(!fstat(pin, &s) && trusted(&s));
        if (S_ISLNK(s.st_mode)) {
            REQUIRE(s.st_nlink == 1);
            entries++;
            record(&s, "l");
            char target[PATH_MAX];
            ssize_t len = readlinkat(pin, "", target, sizeof target);
            REQUIRE(len > 0 && len < (ssize_t)sizeof target && target[0] != '/');
            target[len] = 0;
            field(target);
            int resolved = child(root, path, O_PATH);
            REQUIRE(!close(resolved));
        } else {
            REQUIRE(S_ISDIR(s.st_mode) || (S_ISREG(s.st_mode) && s.st_nlink == 1));
            int item = child(fd, name, O_RDONLY | O_NONBLOCK | O_NOFOLLOW |
                             (S_ISDIR(s.st_mode) ? O_DIRECTORY : 0));
            REQUIRE(!fstat(item, &other));
            same(&s, &other);
            walk(item, &s, depth + 1);
            REQUIRE(!close(item));
        }
        REQUIRE(!fstatat(fd, name, &other, AT_SYMLINK_NOFOLLOW));
        same(&s, &other);
        REQUIRE(!close(pin));
        path[prefix] = 0;
        free(name);
    }
    free(names);
}

static void walk(int fd, const struct stat *before, unsigned depth) {
    bool is_dir = S_ISDIR(before->st_mode);
    entries++;
    record(before, is_dir ? "d" : "f");
    if (is_dir) directory(fd, depth);
    else file_hash(fd, before);
    struct stat after;
    REQUIRE(!fstat(fd, &after));
    same(before, &after);
}

uint8_t check_tree(size_t argc, const char *const *argv) {
    if (argc != 3 || strlen(argv[2]) != 64 || strspn(argv[2], "0123456789abcdef") != 64)
        return 2;
    char digest[65], identity[2][65];
    for (int pass = 0; pass < 2; pass++) {
        root = open_root(argv[1]);
        struct stat s, after;
        REQUIRE(!fstat(root, &s));
        entries = 0; scheduled = 1; bytes = 0;
        hash_start(MANIFEST);
        hash_start(IDENTITY);
        field("xec-linux-tree-v1");
        walk(root, &s, 0);
        int current = open_root(argv[1]);
        REQUIRE(!fstat(current, &after));
        same(&s, &after);
        REQUIRE(!close(current) && !close(root));
        hash_finish(MANIFEST, digest);
        hash_finish(IDENTITY, identity[pass]);
        REQUIRE(!strcmp(argv[2], digest) && entries == scheduled);
    }
    REQUIRE(!strcmp(identity[0], identity[1]));
    REQUIRE(printf("{\"schema\":1,\"sha256\":\"%s\",\"entries\":%u,\"bytes\":%" PRIu64 "}\n",
        digest, entries, bytes) > 0 && !fflush(stdout));
    return 0;
}
