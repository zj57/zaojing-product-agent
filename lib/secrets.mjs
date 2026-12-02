import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { randomBytes, createCipheriv, createDecipheriv } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('../.local/', import.meta.url));
async function masterKey(create = false) {
  if (process.env.DIFY_KEY_ENCRYPTION_KEY) {
    const key = Buffer.from(process.env.DIFY_KEY_ENCRYPTION_KEY, 'base64');
    if (key.length !== 32) throw new Error('Encryption key must be 32 bytes in base64.');
    return key;
  }
  try { return await readFile(`${dir}/master.key`); }
  catch (error) {
    if (!create || error.code !== 'ENOENT') throw error;
    const key = randomBytes(32);
    await writeFile(`${dir}/master.key`, key, { mode: 0o600, flag: 'wx' });
    return key;
  }
}
export async function saveApiKey(value) {
  if (!/^app-[A-Za-z0-9_-]+$/.test(value)) throw new Error('Invalid Dify app key.');
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', await masterKey(true), iv);
  const ciphertext = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  await writeFile(`${dir}/credential.enc`, JSON.stringify({ version: 1, iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), ciphertext: ciphertext.toString('base64') }), { mode: 0o600 });
}
export async function getApiKey() {
  if (process.env.DIFY_API_KEY) return process.env.DIFY_API_KEY;
  const data = JSON.parse(await readFile(`${dir}/credential.enc`, 'utf8'));
  const decipher = createDecipheriv('aes-256-gcm', await masterKey(), Buffer.from(data.iv, 'base64'));
  decipher.setAuthTag(Buffer.from(data.tag, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(data.ciphertext, 'base64')), decipher.final()]).toString('utf8');
}
