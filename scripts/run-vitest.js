/**
 * Runs vitest from a working directory whose drive letter is upper case.
 *
 * On Windows, a shell opened with a lower-case drive letter ("c:\...", which
 * is what VS Code terminals use) makes vitest load two copies of itself and
 * fail with "failed to find the current suite". Normalising the letter before
 * starting vitest avoids that.
 */
const { spawnSync } = require('child_process');
const path = require('path');

let cwd = path.resolve(__dirname, '..');
if (/^[a-z]:/.test(cwd)) cwd = cwd[0].toUpperCase() + cwd.slice(1);

const vitestCli = path.join(cwd, 'node_modules', 'vitest', 'vitest.mjs');
const args = process.argv.slice(2);
const result = spawnSync(process.execPath, [vitestCli, ...(args.length ? args : ['run'])], {
    cwd,
    stdio: 'inherit'
});
process.exit(result.status === null ? 1 : result.status);
