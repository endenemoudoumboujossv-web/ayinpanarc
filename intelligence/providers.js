// AYIN CONNECT (V1) — connecteurs de modeles. Aucune cle n'est stockee par le code :
// les cles viennent uniquement des variables d'environnement du serveur.
export const PROVIDER_CATALOG = [
  { id: 'local', label: 'Mode local (regles, sans IA)', kind: 'local' },
  { id: 'openai', label: 'OpenAI', kind: 'cloud', envKey: 'OPENAI_API_KEY', defaultModel: 'gpt-4o-mini', modelEnv: 'OPENAI_MODEL' },
  { id: 'claude', label: 'Anthropic Claude', kind: 'cloud', envKey: 'ANTHROPIC_API_KEY', defaultModel: 'claude-sonnet-4-5', modelEnv: 'ANTHROPIC_MODEL' },
  { id: 'gemini', label: 'Google Gemini', kind: 'cloud', envKey: 'GEMINI_API_KEY', defaultModel: 'gemini-2.5-flash', modelEnv: 'GEMINI_MODEL' },
  { id: 'mistral', label: 'Mistral AI', kind: 'cloud', envKey: 'MISTRAL_API_KEY', defaultModel: 'mistral-small-latest', modelEnv: 'MISTRAL_MODEL' },
  { id: 'deepseek', label: 'DeepSeek', kind: 'cloud', envKey: 'DEEPSEEK_API_KEY', defaultModel: 'deepseek-chat', modelEnv: 'DEEPSEEK_MODEL' },
  { id: 'ollama', label: 'Ollama (modele local)', kind: 'local-http', envKey: 'OLLAMA_BASE_URL', defaultModel: 'llama3.1', modelEnv: 'OLLAMA_MODEL' }
];
export function providerStatus(env = process.env) {
  return PROVIDER_CATALOG.map((p) => {
    if (p.id === 'local') return { id: p.id, label: p.label, kind: p.kind, configured: true, detail: 'toujours disponible', model: null };
    const configured = Boolean(env[p.envKey]);
    return { id: p.id, label: p.label, kind: p.kind, configured, detail: configured ? `variable ${p.envKey} definie` : `variable ${p.envKey} absente`, model: env[p.modelEnv] || p.defaultModel || null };
  });
}
export function localReply({ messages = [], context = '' } = {}) {
  const last = [...messages].reverse().find((m) => m.role === 'user')?.content ?? '';
  const clean = String(last).replace(/\s+/g, ' ').trim();
  const lines = ["Mode local (sans IA) : aucune cle de modele n'est configuree, je ne peux donc pas rediger de reponse generee.", clean ? `Question recue : « ${clean.slice(0, 220)}${clean.length > 220 ? '...' : ''} »` : ''].filter(Boolean);
  if (context) lines.push(`Contexte memoire : ${String(context).slice(0, 300)}`);
  return lines.join('\n');
}
function cfg(env, key) { const v = env[key]; if (!v) { const e = new Error(`Fournisseur non configure : variable ${key} absente.`); e.code = 'PROVIDER_NOT_CONFIGURED'; throw e; } return v; }
function model(env, p) { return env[p.modelEnv] || p.defaultModel; }
async function postJSON(fetchImpl, url, headers, body, timeoutMs) {
  let res;
  try { res = await fetchImpl(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs) }); }
  catch (err) { const e = new Error(`Appel au fournisseur impossible : ${err.message}`); e.code = 'PROVIDER_UNREACHABLE'; throw e; }
  const text = await res.text(); let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { /* reponse non JSON */ }
  if (!res.ok) { const e = new Error(`Le fournisseur a refuse la requete (HTTP ${res.status}).`); e.code = 'PROVIDER_HTTP_ERROR'; e.status = res.status; throw e; }
  return json ?? {};
}
export async function callProvider(id, { system = '', messages = [], maxTokens = 700, timeoutMs = 30000 } = {}, { env = process.env, fetchImpl = globalThis.fetch } = {}) {
  const p = PROVIDER_CATALOG.find((x) => x.id === id);
  if (!p) { const e = new Error(`Fournisseur inconnu : ${id}`); e.code = 'UNKNOWN_PROVIDER'; throw e; }
  if (id === 'local') { const context = messages.map((m) => m.content).join(' '); return { text: localReply({ messages, context }), provider: 'local', model: null, usage: null }; }
  const key = cfg(env, p.envKey); const m = model(env, p);
  const chat = [{ role: 'system', content: system }, ...messages.filter((x) => x.role !== 'system')];
  if (id === 'claude') {
    const json = await postJSON(fetchImpl, 'https://api.anthropic.com/v1/messages', { 'x-api-key': key, 'anthropic-version': '2023-06-01' }, { model: m, max_tokens: maxTokens, system, messages: messages.filter((x) => x.role !== 'system') }, timeoutMs);
    return { text: (json.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('\n'), provider: id, model: m, usage: json.usage ?? null };
  }
  if (id === 'gemini') {
    const contents = messages.filter((x) => x.role !== 'system').map((x) => ({ role: x.role === 'assistant' ? 'model' : 'user', parts: [{ text: x.content }] }));
    const json = await postJSON(fetchImpl, `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent?key=${encodeURIComponent(key)}`, {}, { system_instruction: { parts: [{ text: system }] }, contents, generationConfig: { maxOutputTokens: maxTokens } }, timeoutMs);
    return { text: (json.candidates?.[0]?.content?.parts || []).map((x) => x.text || '').join(''), provider: id, model: m, usage: json.usageMetadata ?? null };
  }
  const url = id === 'openai' ? 'https://api.openai.com/v1/chat/completions' : id === 'mistral' ? 'https://api.mistral.ai/v1/chat/completions' : id === 'deepseek' ? 'https://api.deepseek.com/v1/chat/completions' : `${String(key).replace(/\/$/, '')}/v1/chat/completions`;
  const json = await postJSON(fetchImpl, url, { Authorization: `Bearer ${key}` }, { model: m, messages: chat, max_tokens: maxTokens }, timeoutMs);
  return { text: json?.choices?.[0]?.message?.content ?? '', provider: id, model: m, usage: json.usage ?? null };
}
