// Routeur de modeles : choisit un fournisseur selon la tache, essaie les suivants configures, retombe sur le mode local.
import { callProvider, providerStatus } from './providers.js';
const TASK_PREF = {
  reasoning: ['openai', 'claude', 'gemini', 'deepseek', 'mistral', 'ollama'],
  research: ['openai', 'claude', 'gemini', 'deepseek', 'mistral', 'ollama'],
  code: ['claude', 'openai', 'deepseek', 'mistral', 'gemini', 'ollama'],
  writing: ['openai', 'claude', 'gemini', 'mistral', 'deepseek', 'ollama'],
  fast: ['gemini', 'mistral', 'openai', 'deepseek', 'claude', 'ollama']
};
export function route(task = 'reasoning', env = process.env) {
  const configured = new Set(providerStatus(env).filter((p) => p.configured && p.id !== 'local').map((p) => p.id));
  const prefs = TASK_PREF[task] || TASK_PREF.reasoning;
  return [...prefs.filter((id) => configured.has(id)), 'local'];
}
export class ModelRouter {
  constructor({ env = process.env, fetchImpl = globalThis.fetch } = {}) { this.env = env; this.fetchImpl = fetchImpl; }
  async complete({ task = 'reasoning', system = '', messages = [], maxTokens = 700, timeoutMs = 30000 } = {}) {
    const attempts = [];
    for (const id of route(task, this.env)) {
      try { const res = await callProvider(id, { system, messages, maxTokens, timeoutMs }, { env: this.env, fetchImpl: this.fetchImpl }); attempts.push({ provider: id, ok: true }); return { ...res, attempts }; }
      catch (err) { attempts.push({ provider: id, ok: false, code: err.code || 'ERROR', message: String(err.message).slice(0, 200) }); }
    }
    const res = await callProvider('local', { system, messages, maxTokens, timeoutMs }, { env: this.env, fetchImpl: this.fetchImpl });
    attempts.push({ provider: 'local', ok: true });
    return { ...res, attempts };
  }
}
