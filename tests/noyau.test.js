import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDatabase, AuditLog } from '../security/audit.js';
import { Memory } from '../core/memory.js';
import { ModelRouter, route } from '../intelligence/model_router.js';
import { evaluateArithmetic, safeResolve } from '../tools/index.js';
import { PermissionPolicy } from '../security/permissions.js';
import { createApp } from '../api/main.js';

test('memoire : enregistrement et rappel par mots-cles', () => {
  const db = openDatabase(':memory:');
  const mem = new Memory(db);
  mem.remember('ThermoScanAI propose un pre-audit thermique a 199 euros TTC', { kind: 'offre', tags: ['thermoscan'] });
  mem.remember('La comptine trois dodos est en attente', { kind: 'note' });
  const r = mem.recall('prix du pre-audit thermique');
  assert.ok(r.length >= 1);
  assert.match(r[0].content, /ThermoScanAI/);
});

test('journal : chaine SHA-256 valide puis detecte une falsification', () => {
  const db = openDatabase(':memory:');
  const audit = new AuditLog(db);
  audit.append({ action: 'test.a', detail: 'un' });
  audit.append({ action: 'test.b', detail: 'deux' });
  assert.equal(audit.verify().ok, true);
  db.prepare("UPDATE audit_log SET detail = 'falsifie' WHERE id = 1").run();
  assert.equal(audit.verify().ok, false);
});

test('routeur : ordre par tache et repli sur le mode local si le fournisseur echoue', async () => {
  const env = { OPENAI_API_KEY: 'x', ANTHROPIC_API_KEY: 'y' };
  assert.deepEqual(route('code', env), ['claude', 'openai', 'local']);
  const failing = async () => { throw new Error('reseau coupe'); };
  const router = new ModelRouter({ env: { OPENAI_API_KEY: 'x' }, fetchImpl: failing });
  const res = await router.complete({ task: 'reasoning', messages: [{ role: 'user', content: 'Bonjour' }] });
  assert.equal(res.provider, 'local');
  assert.equal(res.attempts[0].provider, 'openai');
  assert.equal(res.attempts[0].ok, false);
  assert.match(res.text, /Mode local/);
});

test('routeur : réponse OpenAI valide correctement analysee (faux serveur)', async () => {
  const env = { OPENAI_API_KEY: 'x' };
  const fakeFetch = async () => ({ ok: true, status: 200, text: async () => JSON.stringify({ choices: [{ message: { content: 'Reponse de test' } }] }) });
  const router = new ModelRouter({ env, fetchImpl: fakeFetch });
  const res = await router.complete({ task: 'reasoning', messages: [{ role: 'user', content: 'Saluer' }] });
  assert.equal(res.provider, 'openai');
  assert.equal(res.text, 'Reponse de test');
});

test('calculateur : operations exactes et refus des entrees dangereuses', () => {
  assert.equal(evaluateArithmetic('2 + 3 * (4 - 1)'), 11);
  assert.equal(evaluateArithmetic('10 % 4'), 2);
  assert.throws(() => evaluateArithmetic('1 / 0'), /Division par zero/);
  assert.throws(() => evaluateArithmetic('process.exit()'), /Expression refusee/);
});

test('permissions : faible = auto, moyen = autorisation humaine', () => {
  const pol = new PermissionPolicy();
  assert.equal(pol.decision({ name: 'calculator', risk: 'low' }), 'auto');
  assert.equal(pol.decision({ name: 'file_write', risk: 'medium' }), 'approval');
  assert.equal(pol.decision(undefined), 'denied');
});

test('espace de travail : sortie de dossier refusee', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ayin-ws-'));
  assert.throws(() => safeResolve(root, '../../etc/passwd'), /hors de l'espace/);
  assert.ok(safeResolve(root, 'missions/a.md').startsWith(root));
});

test('API : mission supervisee de bout en bout (arret, autorisation, execution, journal)', async () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), 'ayin-api-'));
  const app = createApp({ dbPath: ':memory:', workspace: ws, env: {} });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const call = async (method, p, body) => { const r = await fetch(base + p, { method, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, json: await r.json() }; };
  try {
    let r = await call('GET', '/health');
    assert.equal(r.status, 200); assert.equal(r.json.status, 'ok');

    r = await call('POST', '/api/v1/chat', { message: 'Bonjour' });
    assert.equal(r.status, 200); assert.equal(r.json.data.provider, 'local'); assert.match(r.json.data.reply, /Mode local/);

    r = await call('POST', '/api/v1/missions', { goal: 'Preparer une fiche de synthese sur la renovation thermique' });
    assert.equal(r.status, 201); const mission = r.json.data; assert.equal(mission.steps.length, 4);
    assert.equal(mission.status, 'draft');

    r = await call('POST', `/api/v1/missions/${mission.id}/run`);
    assert.equal(r.status, 200);
    let m = r.json.data;
    assert.equal(m.status, 'awaiting_approval');
    assert.equal(m.steps[0].status, 'done');
    assert.equal(m.steps[1].status, 'done');
    assert.equal(m.steps[2].status, 'done');
    assert.equal(m.steps[3].status, 'awaiting_approval');
    assert.ok(m.steps[3].approvalId);
    assert.equal(fs.existsSync(path.join(ws, 'missions')), false);

    // Une etape non autorisee ne peut pas etre executee par un simple appel /run.
    r = await call('POST', `/api/v1/missions/${mission.id}/run`);
    assert.equal(r.json.data.status, 'awaiting_approval');

    r = await call('POST', `/api/v1/missions/${mission.id}/steps/s4/approve`, { decision: 'approved' });
    assert.equal(r.status, 200);
    r = await call('POST', `/api/v1/missions/${mission.id}/run`);
    m = r.json.data;
    assert.equal(m.status, 'done');
    assert.equal(m.steps[3].status, 'done');
    const files = fs.readdirSync(path.join(ws, 'missions'));
    assert.equal(files.length, 1);
    assert.match(fs.readFileSync(path.join(ws, 'missions', files[0]), 'utf8'), /Proposition/);

    // Refus humain : la mission s'arrete sans executer l'etape.
    r = await call('POST', '/api/v1/missions', { goal: 'Ecrire un article sur la memoire' });
    const id2 = r.json.data.id;
    r = await call('POST', `/api/v1/missions/${id2}/run`);
    const ap2 = r.json.data.steps[3].approvalId;
    r = await call('POST', `/api/v1/missions/${id2}/steps/s4/approve`, { decision: 'rejected' });
    assert.equal(r.json.data.status, 'rejected');

    r = await call('GET', '/api/v1/audit');
    assert.equal(r.json.data.chain.ok, true);
    const actions = r.json.data.entries.map((e) => e.action);
    assert.ok(actions.includes('approval.requested'));
    assert.ok(actions.includes('approval.approved'));
    assert.ok(actions.includes('tool.executed'));
    assert.ok(actions.includes('approval.rejected'));

    r = await call('POST', '/api/v1/missions', { goal: '' });
    assert.equal(r.status, 400);
    r = await call('GET', '/api/v1/route-inconnue');
    assert.equal(r.status, 404);
    assert.equal(r.json.ok, false);
  } finally {
    await new Promise((r) => app.server.close(r));
    app.close();
  }
});
