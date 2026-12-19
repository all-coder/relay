import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { access, readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { seedDemo } from './seed-demo.mjs';
try {
  // Resolve before seeding; never let a missing CLI trigger a package download.
  const require = createRequire(import.meta.url);
  const manifestPath = require.resolve('expo/package.json');
  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  const executable = typeof manifest.bin === 'string' ? manifest.bin : manifest.bin?.expo;
  if (!executable) throw new Error('The installed Expo package has no CLI entry.');
  const cli = resolve(dirname(manifestPath), executable);
  await access(cli);
  await seedDemo();
  const child = spawn(process.execPath, [cli, 'start', '--web', '--port', '8081'], { cwd: new URL('..', import.meta.url), stdio: 'inherit', env: process.env });
  const forward = signal => { if (!child.killed) child.kill(signal); };
  const interrupt = () => forward('SIGINT');
  const terminate = () => forward('SIGTERM');
  process.on('SIGINT', interrupt);
  process.on('SIGTERM', terminate);
  child.on('error', error => { console.error(error); process.exitCode = 1; });
  child.on('exit', (code, signal) => {
    process.removeListener('SIGINT', interrupt);
    process.removeListener('SIGTERM', terminate);
    process.exitCode = code ?? (signal === 'SIGINT' ? 130 : signal === 'SIGTERM' ? 143 : 1);
  });
} catch (error) { console.error(error); process.exitCode = 1; }
