import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import dotenv from 'dotenv';

let values;
try {
  values = dotenv.parse(readFileSync(new URL('../backend/.env.atlas', import.meta.url)));
} catch {
  console.error('Copy backend/.env.atlas.example to backend/.env.atlas and configure Atlas and the Admin.');
  process.exit(1);
}

const { MONGODB_URI, MONGODB_DB, ADMIN_EMAIL, ADMIN_PASSWORD } = values;
if (!MONGODB_URI?.startsWith('mongodb+srv://') || !MONGODB_DB?.trim() || !ADMIN_EMAIL?.trim() || !ADMIN_PASSWORD) {
  console.error('Set the Atlas SRV connection string and an explicit database name in backend/.env.atlas.');
  process.exit(1);
}

for (const script of ['seed', 'admin']) {
  const result = spawnSync(process.execPath, ['backend/src/' + script + '.ts'], {
    stdio: 'inherit',
    env: { ...process.env, MONGODB_URI, MONGODB_DB, ADMIN_EMAIL, ADMIN_PASSWORD },
  });
  if (result.status !== 0) process.exit(result.status || 1);
}
