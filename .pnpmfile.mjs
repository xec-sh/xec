// pnpm reads file modes from the source manifest even on Windows. They are
// pack inputs only. Keep the registry manifest limited to publisher settings.
export const hooks = {
  beforePacking(pkg) {
    if (pkg.name !== '@xec-sh/linux-fs') return pkg;
    const { executableFiles, ...publishConfig } = pkg.publishConfig;
    const expected = new Set(['rename-noreplace', 'verify-tree'].flatMap(helper =>
      ['x64', 'arm64'].map(arch => './dist/' + helper + '-' + arch)));
    if (!Array.isArray(executableFiles) || executableFiles.length !== expected.size ||
        !executableFiles.every(file => expected.delete(file))) {
      throw new Error('Unexpected Linux helper executable list');
    }
    return { ...pkg, publishConfig };
  },
};
