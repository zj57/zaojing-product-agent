import { getApiKey } from '../lib/secrets.mjs';
const key = await getApiKey();
for (const endpoint of ['info', 'parameters']) {
  const response = await fetch(`https://api.dify.ai/v1/${endpoint}`, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(30000) });
  console.log(endpoint, response.status, JSON.stringify(await response.json()));
}
