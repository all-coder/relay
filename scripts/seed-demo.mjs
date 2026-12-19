import { writeFile, rename } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { createScenario } from '../src/data/demo/scenario.mjs';
export async function seedDemo() {
  const target = fileURLToPath(new URL('../src/data/demo/generated.json', import.meta.url));
  const temporary = `${target}.tmp`;
  // Stable IDs and revision make repeated seeding insert-only on each client.
  await writeFile(temporary, JSON.stringify({ enabled: true, revision: 'valley-v1', session: new Date().toISOString(), data: createScenario() }, null, 2) + '\n');
  await rename(temporary, target);
  console.log('Demo fixtures enabled. Restart Expo and reload each client to hydrate.');
}
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  seedDemo().catch(error => { console.error(error); process.exitCode = 1; });
}
