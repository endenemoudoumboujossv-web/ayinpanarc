// AYIN BRAIN — planificateur V1 : choisit un agent selon l'objectif et produit des etapes explicites.
export const AGENTS = [
  { id: 'research', name: 'Chercheur', task: 'research', keywords: ['recherche', 'etude', 'source', 'documentaire', 'analyser', 'analyse', 'veille', 'comparer'] },
  { id: 'developer', name: 'Developpeur', task: 'code', keywords: ['code', 'coder', 'developp', 'programme', 'script', 'logiciel', 'api', 'bug', 'test'] },
  { id: 'creator', name: 'Createur', task: 'writing', keywords: ['image', 'video', 'musique', 'texte', 'article', 'redige', 'histoire', 'contenu'] },
  { id: 'business', name: 'Business', task: 'reasoning', keywords: ['entreprise', 'business', 'client', 'vente', 'offre', 'prix', 'marketing', 'automatis'] },
  { id: 'general', name: 'Generaliste', task: 'reasoning', keywords: [] }
];

function norm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }

export function pickAgent(goal) {
  const g = norm(goal); let best = AGENTS[AGENTS.length - 1]; let bestScore = 0;
  for (const a of AGENTS) { const score = a.keywords.filter((k) => g.includes(k)).length; if (score > bestScore) { best = a; bestScore = score; } }
  return best;
}

export function slugify(goal) {
  const s = norm(goal).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48);
  return s || 'mission';
}

export function buildPlan(goal, { tools }) {
  const agent = pickAgent(goal);
  const steps = [];
  const push = (title, tool, args) => steps.push({ id: `s${steps.length + 1}`, title, tool, args, risk: tools.get(tool)?.risk || 'high', status: 'pending', approvalId: null, result: null, error: null });
  push('Relire la memoire utile', 'memory_recall', { query: goal, limit: 5 });
  push(`Rediger la proposition (${agent.name})`, 'assistant_generate', { task: agent.task, prompt: `Objectif : ${goal}\nMemoires disponibles : {{steps.s1}}\nRedige une proposition de travail concise en francais : objectif reformule, etapes concretes, hypotheses, limites. N'invente ni source, ni resultat, ni capacite.` });
  push('Enregistrer la proposition en memoire', 'memory_save', { content: '{{steps.s2}}', kind: 'plan', tags: [`agent:${agent.id}`] });
  push('Ecrire le dossier de mission', 'file_write', { path: `missions/${slugify(goal)}.md`, content: `# Mission\n\n${goal}\n\n## Proposition (${agent.name})\n\n{{steps.s2}}\n` });
  return { agent: agent.id, agentName: agent.name, steps };
}
