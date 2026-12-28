// AYIN TOOLS — outils deterministes du noyau V1.
import fs from 'node:fs';
import path from 'node:path';
import { RISK } from '../security/permissions.js';
/** Evaluateur arithmetique sans eval : + - * / % et parentheses. */
export function evaluateArithmetic(input) {
  const s = String(input ?? '').replace(/\s+/g, '');
  if (!s) throw new Error('Expression vide.');
  if (s.length > 200) throw new Error('Expression trop longue (200 caracteres maximum).');
  if (!/^[0-9+\-*/().%]+$/.test(s)) throw new Error('Expression refusee : chiffres et operateurs + - * / % ( ) uniquement.');
  let pos = 0; const peek = () => s[pos];
  function parseExpr() { let v = parseTerm(); while (peek() === '+' || peek() === '-') { const op = s[pos++]; const r = parseTerm(); v = op === '+' ? v + r : v - r; } return v; }
  function parseTerm() { let v = parseFactor(); while (peek() === '*' || peek() === '/' || peek() === '%') { const op = s[pos++]; const r = parseFactor(); if ((op === '/' || op === '%') && r === 0) throw new Error('Division par zero impossible.'); v = op === '*' ? v * r : op === '/' ? v / r : v % r; } return v; }
  function parseFactor() {
    if (peek() === '+') { pos++; return parseFactor(); }
    if (peek() === '-') { pos++; return -parseFactor(); }
    if (peek() === '(') { pos++; const v = parseExpr(); if (peek() !== ')') throw new Error('Parenthese fermante manquante.'); pos++; return v; }
    const start = pos; while (pos < s.length && /[0-9.]/.test(s[pos])) pos++;
    if (start === pos) throw new Error('Expression invalide.');
    const n = Number(s.slice(start, pos)); if (!Number.isFinite(n)) throw new Error('Nombre invalide.'); return n;
  }
  const value = parseExpr();
  if (pos !== s.length) throw new Error("Symbole inattendu dans l'expression.");
  if (!Number.isFinite(value)) throw new Error('Resultat non representable.');
  return value;
}
export function safeResolve(root, rel) {
  const base = path.resolve(root); const target = path.resolve(base, String(rel ?? ''));
  if (target !== base && !target.startsWith(base + path.sep)) { const e = new Error("Chemin refuse : hors de l'espace de travail autorise."); e.code = 'PATH_OUTSIDE_WORKSPACE'; e.status = 400; throw e; }
  return target;
}
export function createTools({ memory, router, workspace }) {
  const root = path.resolve(workspace); fs.mkdirSync(root, { recursive: true });
  const tools = new Map(); const add = (t) => tools.set(t.name, t);
  add({ name: 'clock', risk: RISK.LOW, description: "Retourne la date et l'heure courantes (ISO).", run: async () => ({ now: new Date().toISOString() }) });
  add({ name: 'calculator', risk: RISK.LOW, description: 'Calcul arithmetique exact (+ - * / % parentheses).', run: async ({ expression }) => ({ expression: String(expression ?? ''), result: evaluateArithmetic(expression) }) });
  add({ name: 'memory_recall', risk: RISK.LOW, description: 'Recherche dans la memoire persistante.', run: async ({ query = '', limit = 5 }) => ({ memories: memory.recall(query, limit) }) });
  add({ name: 'memory_save', risk: RISK.LOW, description: 'Enregistre une note en memoire persistante.', run: async ({ content, kind = 'note', tags = [] }) => memory.remember(content, { kind, tags }) });
  add({ name: 'assistant_generate', risk: RISK.LOW, description: 'Redige un contenu avec le routeur de modeles (mode local si aucune cle).', run: async ({ task = 'reasoning', prompt = '' }) => { const res = await router.complete({ task, system: "Tu es AYINPANARC, noyau open source. Reponds en francais, de facon concise. Distingue fait verifie, hypothese et inconnu. N'invente aucun resultat ni source.", messages: [{ role: 'user', content: String(prompt) }] }); return { text: res.text, provider: res.provider, model: res.model }; } });
  add({ name: 'file_read', risk: RISK.LOW, description: "Lit un fichier de l'espace de travail.", run: async ({ path: rel }) => { const target = safeResolve(root, rel); if (!fs.existsSync(target)) { const e = new Error(`Fichier introuvable : ${rel}`); e.code = 'NOT_FOUND'; e.status = 404; throw e; } return { path: rel, content: fs.readFileSync(target, 'utf8') }; } });
  add({ name: 'file_write', risk: RISK.MEDIUM, description: "Ecrit un fichier dans l'espace de travail (autorisation humaine requise).", run: async ({ path: rel, content = '' }) => { const target = safeResolve(root, rel); fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(target, String(content), 'utf8'); return { written: rel, bytes: Buffer.byteLength(String(content), 'utf8') }; } });
  add({ name: 'file_list', risk: RISK.LOW, description: "Liste les fichiers de l'espace de travail.", run: async () => { const out = []; const walk = (dir) => { for (const d of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, d.name); if (d.isDirectory()) walk(p); else out.push(path.relative(root, p)); } }; walk(root); return { files: out.slice(0, 200) }; } });
  return tools;
}
