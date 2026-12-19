import { writeFile, rename } from 'node:fs/promises';
const target = new URL('../src/data/demo/generated.json', import.meta.url);
const temporary = new URL('../src/data/demo/generated.json.tmp', import.meta.url);
try {
  await writeFile(temporary, JSON.stringify({ enabled: false, revision: 'disabled', session: '', data: null }) + '\n');
  await rename(temporary, target);
  console.log('Demo disabled. Restart Expo and reload each client to remove only tagged demo records.');
} catch (error) { console.error(error); process.exitCode = 1; }
