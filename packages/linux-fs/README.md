# Local Linux file publication

`@xec-sh/linux-fs` publishes a complete, previously synced file exactly when its destination name is free. Install this package on Linux x64 or arm64 for local operations that need the kernel's atomic no-replace guarantee.

Set the [project registry](https://xec.sh/docs/introduction/installation#project-installation) for npm or pnpm 12. Public installs need no token.

```sh
npm install --save-exact @xec-sh/linux-fs@0.13.9
```

```js
import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import { renameNoReplace } from '@xec-sh/linux-fs';

const directory = await open('/var/lib/my-app/records',
  constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
try {
  // This caller owns the staged name and has fsynced its complete contents.
  await renameNoReplace(directory, '.staged-record', 'record.json');
} finally {
  await directory.close();
}
```

Both arguments are distinct single path components in the open directory. Keep the handle open until the operation settles. The directory must be owned by root or the effective user and deny group/other writes. The caller owns the source name throughout the operation and is responsible for the trust of the directory it opens. The staged file must be regular with one hard link. The helper checks the source without following its final component. An existing destination of any type, including a dangling symlink, occupies its name.

Pass an optional fourth `AbortSignal` to cancel. An already aborted signal refuses the operation before it starts. Cancellation after launch waits for the helper to exit and can leave the publication outcome unknown.

On success the kernel has renamed the inode with `RENAME_NOREPLACE` and the helper has synced the directory. The published file retains one link. `RenameNoReplaceError.outcome` and `.code` distinguish these outcomes:

- `not-published` covers a confirmed refusal, including `EEXIST`, an unsupported operation, or a missing executable. Inspect an existing record to decide whether it matches the attempted operation.
- `published-not-synced` means the rename succeeded and syncing the directory failed. Its crash durability is unknown.
- `unknown` covers an interrupted or unrecognised helper result or an I/O error during the rename. Reconcile the destination with the expected inode or record before retrying.

Use a local Linux filesystem that implements no-replace rename and directory fsync. Network filesystems can report failure after a remote rename has committed. No remote executor is part of this API. A process crash before the rename can leave the staged name. A process crash after the rename leaves just the published name for that inode. Power-loss durability requires both the prior file sync and successful directory sync.

## Verify a staged Linux tree

On a trusted macOS or Linux controller, describe a private, quiescent source
directory before transferring it. The caller must own the complete source.

```js
import { describeLinuxTree, linuxTreeVerifierPath } from '@xec-sh/linux-fs';
const expected = await describeLinuxTree('/var/lib/release/source');
const helper = linuxTreeVerifierPath('x64');
```

The optional second argument to `describeLinuxTree` is an AbortSignal.
Invalid paths, changed entries and cancellation reject the whole operation.
Use the canonical absolute path. The digest covers all directories including
the root, UTF-8 names, exact permission bits, file sizes and SHA-256 hashes,
and literal relative link targets. Expected ownership on Linux is root:root
and link modes are projected to 0777. The limits are 1,000,000 entries,
128 levels, 4,095 bytes per relative path or target and 40 link traversals.
Hard links to files or links, dangling or escaping links, special files,
special permission bits and group or world write access are refused.

Select `x64` or `arm64` for the destination architecture. Authenticate the
helper through an independent trusted channel and pin its hash before running
it outside the candidate directory. Supply two arguments, the canonical
absolute path of the staged tree and the controller's lowercase
`expected.sha256`. Linux must support `openat2`. Each path component from
`/` must be a physical directory owned by root:root without group or world
write access. Nested mounts are refused. The helper does two read-only walks
and compares inode metadata across them.

Require exit zero and a single JSON line matching the controller result
exactly, including `schema: 1`, `sha256`, `entries` (including the root)
and `bytes` (regular files only). Exit 1 means verification failed and 2
means invalid arguments. A timeout or a lost reply leaves verification
unconfirmed. Repeat the read before proceeding. Keep exclusive ownership
of the staging location until installation. This is a point-in-time check.
It neither installs files nor authenticates the source or checks extended
attributes. Use a freshly created private tree without inherited ACLs or
file capabilities.

The npm archive includes the static executables. Installation needs no
download or compilation. Builds use Zig 0.15.2, its standard SHA-256
implementation and the included C and Zig sources.

The source manifest lists all four helpers in `publishConfig.executableFiles`
so pnpm writes mode 0755 even when preparing the archive on Windows.
The workspace `beforePacking` hook validates that list and omits this build
setting from the published manifest. Release verification reads the modes
from the archive itself.

After a registry release, copy the source commit, version, archive size and
SHA-512 integrity from the sealed batch into `.github/linux-fs-release.json`.
The release check on main reads the tagged archive back from the registry
and runs the same installed consumer tests on native x64 and arm64 runners.
It prints the installed verifier hashes for the receiving project.
This check does not publish packages or rebuild the helpers.
