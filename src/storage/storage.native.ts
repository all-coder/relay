import * as SQLite from 'expo-sqlite';
let database: Promise<SQLite.SQLiteDatabase> | undefined;
function open() {
  if (!database) database = SQLite.openDatabaseAsync('relay.db').then(async db => {
    await db.execAsync('CREATE TABLE IF NOT EXISTS app_state (id INTEGER PRIMARY KEY, value TEXT NOT NULL)');
    return db;
  }).catch(error => { database = undefined; throw error; });
  return database;
}
export async function readSnapshot(): Promise<string | null> {
  const row = await (await open()).getFirstAsync<{ value: string }>('SELECT value FROM app_state WHERE id = 1');
  return row?.value ?? null;
}
export async function writeSnapshot(value: string): Promise<void> {
  await (await open()).runAsync('INSERT INTO app_state (id, value) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET value = excluded.value', value);
}
