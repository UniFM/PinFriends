import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const template = readFileSync(new URL('../.env.example', import.meta.url), 'utf8');
const values = template.replace(/=$/gm, () => '=' + randomBytes(24).toString('hex'));
try {
  writeFileSync(new URL('../.env', import.meta.url), values, { flag: 'wx', mode: 0o600 });
  console.log('Created local .env');
} catch (err) {
  if (err.code !== 'EEXIST') throw err;
  console.log('Keeping existing .env');
}
