import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(import.meta.url);
const vite = require.resolve('vite/package.json');
const children = [
  spawn(process.execPath, ['src/server.ts'], { cwd: resolve(root, 'backend'), stdio: 'inherit' }),
  spawn(process.execPath, [resolve(vite, '../bin/vite.js')], { cwd: resolve(root, 'frontend'), stdio: 'inherit' }),
];
function stop() {
  for (const child of children) if (child.exitCode === null) child.kill();
}
for (const child of children) {
  child.on('exit', code => {
    if (code) process.exitCode = code;
    stop();
  });
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
