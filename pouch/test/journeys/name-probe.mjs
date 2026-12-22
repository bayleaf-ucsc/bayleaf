import { BASE_URL, createSealedClient, sealedFetch } from '../../src/sealed.ts';
const bearerToken = process.env.BAYLEAF_API_KEY;
if (!bearerToken) throw new Error('BAYLEAF_API_KEY not set');
const client = createSealedClient({ bearerToken, cacheSecret: crypto.randomUUID() });
await client.ready();
const response = await sealedFetch(async () => client)(BASE_URL + 'chat/completions', {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: 'glm-5-3', max_tokens: 40, stream: false, chat_template_kwargs: { enable_thinking: false }, messages: [
 { role: 'system', content: 'You name conversations. Reply with only a 2-5 word title in the language of the conversation. No quotes, no trailing period.' },
 { role: 'user', content: 'User: Please write a python script that counts words in /work/essay.txt\nTools used: write, bash\nAssistant: I wrote /work/count.py and ran it: 512 words.' }] }),
});
if (!response.ok) throw new Error(`Sealed HTTP ${response.status}`);
const r = await response.json();
console.log(JSON.stringify(r.choices[0], null, 1), r.usage);
