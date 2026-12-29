// AYINPANARC — API HTTP du noyau V1 (Node 22, bibliotheque standard uniquement).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { openDatabase, AuditLog } from '../security/audit.js';
import { Memory } from '../core/memory.js';
import { ModelRouter } from '../intelligence/model_router.js';
import { providerStatus } from '../intelligence/providers.js';
import { createTools } from '../tools/index.js';
import { PermissionPolicy } from '../security/permissions.js';
import { ApprovalGate } from '../security/approval.js';
import { Orchestrator } from '../core/orchestrator.js';
import { Brain } from '../core/brain.js';
import { providerStats } from '../intelligence/learning.js';
import { SuiteCatalog } from '../suite/service.js';
import { Social } from '../social/service.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND = path.join(__dirname, '..', 'frontend', 'index.html');
const SUITE_FRONTEND = path.join(__dirname, '..', 'frontend', 'suite.html');
const TELETRAVAIL_FRONTEND = path.join(__dirname, '..', 'frontend', 'teletravail.html');
export const VERSION = '0.3.0';

// Etat honnete de chaque module : ce qui existe vraiment dans cette V1.
export const MODULES = [
  { id: 'brain', name: 'AYIN BRAIN', status: 'partiel', detail: 'Orchestration + routeur de modeles operationnels. Raisonnement propre au modele choisi, pas un modele entraine.' },
  { id: 'memory', name: 'AYIN MEMORY', status: 'v1', detail: 'SQLite, recherche par mots-cles. pgvector non branche.' },
  { id: 'research', name: 'AYIN RESEARCH', status: 'planifie', detail: 'Aucun acces web dans cette V1.' },
  { id: 'create', name: 'AYIN CREATE', status: 'planifie', detail: 'Aucune generation image, video ou musique.' },
  { id: 'code', name: 'AYIN CODE', status: 'planifie', detail: 'Agent Developpeur : plan seulement.' },
  { id: 'agents', name: 'AYIN AGENTS', status: 'partiel', detail: 'Missions a etapes avec autorisation humaine par etape.' },
  { id: 'connect', name: 'AYIN CONNECT', status: 'partiel', detail: 'Connecteurs OpenAI, Claude, Gemini, Mistral, DeepSeek, Ollama : code ecrit, aucun appele reel teste ici.' },
  { id: 'robotics', name: 'AYIN ROBOTICS', status: 'planifie', detail: 'Non commence.' },
  { id: 'education', name: 'AYIN EDUCATION', status: 'planifie', detail: 'Non commence.' },
  { id: 'business', name: 'AYIN BUSINESS', status: 'planifie', detail: 'Agent Business : plan seulement.' },
  { id: 'world', name: 'AYIN WORLD', status: 'planifie', detail: 'Interface V1 en francais ; application 20 langues separee (index.html).' },
  { id: 'evolve', name: 'AYIN EVOLVE', status: 'partiel', detail: 'Statistiques descriptives du journal. Aucune modification automatique.' },
  { id: 'suite', name: 'AYIN SUITE', status: 'v1', detail: 'Catalogue des 45 applications et micro-SaaS du registre (etat au 27/12/2026). Liens externes : aucune fusion technique.' },
  { id: 'social', name: 'AYIN SOCIAL', status: 'v1', detail: "Micro-reseau local : profils, publications, abonnements, mentions j'aime. SQLite, sans federation ni messages prives." },
  { id: 'teletravail', name: 'AYIN TELETRAVAIL', status: 'v1', detail: '14 plateformes et priorites, suivi local des statuts. Aucun compte cree, aucune donnee envoyee.' }
];

class HttpError extends Error { constructor(status, code, message) { super(message); this.status = status; this.code = code; } }

function sendJSON(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body), 'Cache-Control': 'no-store' });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > 1_000_000) { reject(new HttpError(413, 'BODY_TOO_LARGE', 'Corps de requete trop volumineux (1 Mo maximum).')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { if (!chunks.length) return resolve({}); try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(new HttpError(400, 'INVALID_JSON', 'Le corps de la requete doit etre un JSON valide.')); } });
    req.on('error', reject);
  });
}

export function createApp(options = {}) {
  const env = options.env || process.env;
  const dbPath = options.dbPath || env.AYIN_DB || path.join(process.cwd(), 'data', 'ayinpanarc.db');
  if (dbPath !== ':memory:') fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
  const db = openDatabase(dbPath);
  const audit = new AuditLog(db);
  const memory = new Memory(db);
  const router = new ModelRouter({ env, fetchImpl: options.fetchImpl });
  const workspace = options.workspace || env.AYIN_WORKSPACE || path.join(process.cwd(), 'workspace');
  const tools = createTools({ memory, router, workspace });
  const policy = new PermissionPolicy();
  const approvals = new ApprovalGate({ audit });
  const orchestrator = new Orchestrator({ db, tools, policy, approvals, audit });
  const brain = new Brain({ memory, router, audit });
  const suite = new SuiteCatalog();
  const social = new Social(db);

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const p = url.pathname;
      const method = req.method || 'GET';

      if (method === 'GET' && (p === '/' || p === '/index.html')) {
        const html = fs.readFileSync(FRONTEND, 'utf8');
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': Buffer.byteLength(html), 'Cache-Control': 'no-store' });
        return res.end(html);
      }
      if (method === 'GET' && (p === '/suite' || p === '/suite.html')) {
        const html = fs.readFileSync(SUITE_FRONTEND, 'utf8');
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': Buffer.byteLength(html), 'Cache-Control': 'no-store' });
        return res.end(html);
      }
      if (method === 'GET' && (p === '/teletravail' || p === '/teletravail.html')) {
        const html = fs.readFileSync(TELETRAVAIL_FRONTEND, 'utf8');
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': Buffer.byteLength(html), 'Cache-Control': 'no-store' });
        return res.end(html);
      }
      if (method === 'GET' && p === '/health') return sendJSON(res, 200, { ok: true, name: 'AYINPANARC', version: VERSION, status: 'ok' });
      if (method === 'GET' && p === '/api/v1/info') return sendJSON(res, 200, { ok: true, data: { name: 'AYINPANARC', version: VERSION, license: 'MIT', modules: MODULES, providers: providerStatus(env), policy: policy.describe() } });

      if (method === 'POST' && p === '/api/v1/chat') {
        const body = await readBody(req);
        const result = await brain.chat(body.message);
        return sendJSON(res, 200, { ok: true, data: result });
      }

      if (method === 'GET' && p === '/api/v1/memory') {
        const q = url.searchParams.get('q');
        const limit = Number(url.searchParams.get('limit') || 20);
        return sendJSON(res, 200, { ok: true, data: q ? memory.recall(q, limit) : memory.list(limit) });
      }
      if (method === 'POST' && p === '/api/v1/memory') {
        const body = await readBody(req);
        try { return sendJSON(res, 201, { ok: true, data: memory.remember(body.content, { kind: body.kind, tags: body.tags }) }); }
        catch (e) { throw new HttpError(400, 'INVALID_MEMORY', e.message); }
      }

      if (method === 'GET' && p === '/api/v1/missions') return sendJSON(res, 200, { ok: true, data: orchestrator.listMissions(url.searchParams.get('limit')) });
      if (method === 'POST' && p === '/api/v1/missions') { const body = await readBody(req); return sendJSON(res, 201, { ok: true, data: orchestrator.createMission(body.goal) }); }

      let m = p.match(/^\/api\/v1\/missions\/([^/]+)\/run$/);
      if (method === 'POST' && m) { const body = await readBody(req); return sendJSON(res, 200, { ok: true, data: await orchestrator.runMission(decodeURIComponent(m[1])) }); }

      m = p.match(/^\/api\/v1\/missions\/([^/]+)\/steps\/([^/]+)\/approve$/);
      if (method === 'POST' && m) {
        const body = await readBody(req);
        const mission = orchestrator.decideStep(decodeURIComponent(m[1]), decodeURIComponent(m[2]), body.decision);
        return sendJSON(res, 200, { ok: true, data: mission });
      }

      m = p.match(/^\/api\/v1\/missions\/([^/]+)$/);
      if (method === 'GET' && m) return sendJSON(res, 200, { ok: true, data: orchestrator.getMission(decodeURIComponent(m[1])) });

      if (method === 'GET' && p === '/api/v1/suite') return sendJSON(res, 200, { ok: true, data: { ...suite.stats(), apps: suite.list({ status: url.searchParams.get('status'), q: url.searchParams.get('q') }) } });
      m = p.match(/^\/api\/v1\/suite\/([^/]+)$/);
      if (method === 'GET' && m) {
        const app = suite.get(decodeURIComponent(m[1]));
        if (!app) return sendJSON(res, 404, { ok: false, error: { code: 'APP_NOT_FOUND', message: 'Application inconnue : ' + decodeURIComponent(m[1]) } });
        return sendJSON(res, 200, { ok: true, data: app });
      }

      if (method === 'GET' && p === '/api/v1/social/profiles') return sendJSON(res, 200, { ok: true, data: social.listProfiles(url.searchParams.get('limit')) });
      if (method === 'POST' && p === '/api/v1/social/profiles') { const body = await readBody(req); return sendJSON(res, 201, { ok: true, data: social.createProfile(body.handle, body.displayName) }); }
      m = p.match(/^\/api\/v1\/social\/profiles\/([^/]+)$/);
      if (method === 'GET' && m) return sendJSON(res, 200, { ok: true, data: social.profile(decodeURIComponent(m[1])) });

      if (method === 'GET' && p === '/api/v1/social/feed') return sendJSON(res, 200, { ok: true, data: social.feed({ handle: url.searchParams.get('handle'), limit: url.searchParams.get('limit') }) });
      if (method === 'POST' && p === '/api/v1/social/posts') { const body = await readBody(req); return sendJSON(res, 201, { ok: true, data: social.createPost(body.handle, body.body) }); }
      m = p.match(/^\/api\/v1\/social\/posts\/([^/]+)\/like$/);
      if (method === 'POST' && m) { const body = await readBody(req); return sendJSON(res, 200, { ok: true, data: social.like(decodeURIComponent(m[1]), body.handle) }); }
      if (method === 'POST' && p === '/api/v1/social/follows') { const body = await readBody(req); return sendJSON(res, 201, { ok: true, data: social.follow(body.follower, body.followee) }); }

      if (method === 'GET' && p === '/api/v1/audit') return sendJSON(res, 200, { ok: true, data: { entries: audit.list(url.searchParams.get('limit') || 50), chain: audit.verify() } });
      if (method === 'GET' && p === '/api/v1/stats') return sendJSON(res, 200, { ok: true, data: providerStats(audit) });

      return sendJSON(res, 404, { ok: false, error: { code: 'NOT_FOUND', message: `Route inconnue : ${method} ${p}` } });
    } catch (err) {
      const status = err.status && Number.isInteger(err.status) ? err.status : 500;
      const code = err.code || (status === 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR');
      const message = status === 500 ? `Erreur interne du serveur : ${err.message}` : err.message;
      if (status === 500) audit.append({ actor: 'api', action: 'api.error', detail: `${code}: ${err.message}` }).valueOf?.();
      return sendJSON(res, status, { ok: false, error: { code, message } });
    }
  });

  return { server, db, services: { audit, memory, router, tools, policy, approvals, orchestrator, brain, suite, social, workspace }, close() { try { db.close(); } catch { /* ignore */ } } };
}

const isEntry = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isEntry) {
  const port = Number(process.env.PORT || 8787);
  const app = createApp();
  app.server.listen(port, () => { console.log(`AYINPANARC V${VERSION} — console : http://localhost:${port}  (API : /api/v1/info)`); });
}
