import { BASE_URL, createSealedClient, sealedFetch } from '../../src/sealed.ts';
const bearerToken = process.env.BAYLEAF_API_KEY;
if (!bearerToken) throw new Error('BAYLEAF_API_KEY not set');
const client = createSealedClient({ bearerToken, cacheSecret: crypto.randomUUID() });
await client.ready();
const response = await sealedFetch(async () => client)(BASE_URL + 'chat/completions', {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: 'glm-5-3', max_tokens: 400, stream: false, messages: [
 { role: 'user', content: 'Write a 2-5 word title for the conversation below, in its language. Output the title alone: no quotes, no explanation, no trailing period.\n\n<conversation>\nUser: Please write a python script that counts words in /work/essay.txt\nTools used: write, bash\nAssistant: I wrote /work/count.py and ran it: 512 words.\n</conversation>' }] }),
});
if (!response.ok) throw new Error(`Sealed HTTP ${response.status}`);
const r = await response.json();
console.log(JSON.stringify(r.choices[0].message.content), r.choices[0].finish_reason, r.usage.completion_tokens);
