import test from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../security/audit.js';
import { SuiteCatalog } from '../suite/service.js';
import { Social, SocialError } from '../social/service.js';
import { createApp } from '../api/main.js';

test('suite : catalogue de 45 applications, etats et filtres', () => {
  const suite = new SuiteCatalog();
  const s = suite.stats();
  assert.equal(s.total, 45);
  assert.equal(s.en_ligne + s.prototype + s.concept + s.hors_service + s.autre, 45);
  assert.ok(s.avec_lien > 0 && s.avec_lien < 45);
  assert.equal(suite.list().length, 45);
  const proto = suite.list({ status: 'prototype' });
  assert.ok(proto.length > 0 && proto.every((a) => a.status === 'prototype'));
  assert.ok(suite.list({ q: 'thermoscan' }).length >= 1);
  const ts = suite.get('SET-039');
  assert.ok(ts && /ThermoScanAI/.test(ts.name));
  assert.equal(suite.get('INCONNU'), null);
  // Toute URL du catalogue doit etre http(s), jamais un schema executable.
  for (const a of suite.list()) if (a.url) assert.match(a.url, /^https:\/\//);
});

test('social : profils, publication, j aime idempotent, abonnements et fil', () => {
  const db = openDatabase(':memory:');
  const social = new Social(db);
  assert.throws(() => social.createProfile('AB', 'x'), (e) => e instanceof SocialError && e.code === 'INVALID_HANDLE');
  const david = social.createProfile('David', 'David O.');
  assert.equal(david.handle, 'david');
  assert.throws(() => social.createProfile('david', 'Doublon'), (e) => e.code === 'HANDLE_TAKEN');
  social.createProfile('amina', 'Amina');
  assert.throws(() => social.createPost('david', '   '), (e) => e.code === 'EMPTY_POST');
  assert.throws(() => social.createPost('david', 'x'.repeat(501)), (e) => e.code === 'POST_TOO_LONG');
  const p1 = social.createPost('david', 'Premiere publication');
  assert.equal(p1.likes, 0);
  const p2 = social.createPost('amina', 'Bonjour depuis le reseau');
  // J'aime deux fois avec le meme profil : compte une seule fois.
  assert.equal(social.like(p2.id, 'david').likes, 1);
  assert.equal(social.like(p2.id, 'david').likes, 1);
  assert.equal(social.getPost(p2.id, 'david').liked, true);
  assert.equal(social.getPost(p2.id, 'amina').liked, false);
  // Abonnement : david suit amina, il voit donc son post dans son fil.
  assert.throws(() => social.follow('david', 'david'), (e) => e.code === 'SELF_FOLLOW');
  assert.throws(() => social.follow('david', 'inconnu'), (e) => e.code === 'PROFILE_NOT_FOUND');
  const before = social.feed({ handle: 'david' }).map((p) => p.id);
  assert.deepEqual(before, [p1.id]);
  social.follow('david', 'amina');
  social.follow('david', 'amina'); // idempotent
  const after = social.feed({ handle: 'david' }).map((p) => p.id);
  assert.deepEqual(after, [p2.id, p1.id]);
  assert.equal(social.profile('david').following, 1);
  assert.equal(social.profile('amina').followers, 1);
  assert.equal(social.feed().length, 2);
});

test('api v2 : suite, page et reseau social de bout en bout', async () => {
  const app = createApp({ dbPath: ':memory:' });
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + app.server.address().port;
  const post = (path, body) => fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  try {
    let r = await fetch(base + '/api/v1/suite');
    let j = await r.json();
    assert.equal(r.status, 200); assert.equal(j.data.total, 45); assert.equal(j.data.apps.length, 45);
    r = await fetch(base + '/api/v1/suite?status=prototype');
    j = await r.json();
    assert.ok(j.data.apps.length > 0 && j.data.apps.every((a) => a.status === 'prototype'));
    r = await fetch(base + '/api/v1/suite/SET-039');
    j = await r.json(); assert.equal(j.data.id, 'SET-039');
    r = await fetch(base + '/suite');
    assert.equal(r.status, 200);
    const html = await r.text(); assert.match(html, /Réseau Ayin/); assert.match(html, /api\/v1\/suite/);
    r = await fetch(base + '/');
    assert.match(await r.text(), /href="\/suite"/);
    r = await fetch(base + '/teletravail');
    assert.equal(r.status, 200);
    const tele = await r.text();
    assert.match(tele, /14 plateformes réunies/);
    assert.match(tele, /ai-opportunities\.lionbridge\.com/);
    assert.match(tele, /initiative|Inscription gratuite/i);

    r = await post('/api/v1/social/profiles', { handle: 'david', displayName: 'David' });
    assert.equal(r.status, 201);
    r = await post('/api/v1/social/profiles', { handle: 'david', displayName: 'Doublon' });
    assert.equal(r.status, 409);
    r = await post('/api/v1/social/profiles', { handle: 'amina', displayName: 'Amina' });
    assert.equal(r.status, 201);

    r = await post('/api/v1/social/posts', { handle: 'david', body: 'Premier message' });
    j = await r.json(); assert.equal(r.status, 201); const pid = j.data.id;
    r = await post('/api/v1/social/posts', { handle: 'amina', body: 'Reponse d Amina' });
    const aid = (await r.json()).data.id;

    r = await post('/api/v1/social/posts/' + aid + '/like', { handle: 'david' });
    j = await r.json(); assert.equal(j.data.likes, 1);
    r = await post('/api/v1/social/posts/' + aid + '/like', { handle: 'david' });
    assert.equal((await r.json()).data.likes, 1);

    r = await post('/api/v1/social/follows', { follower: 'david', followee: 'amina' });
    assert.equal(r.status, 201);
    r = await fetch(base + '/api/v1/social/feed?handle=david');
    j = await r.json();
    assert.deepEqual(j.data.map((p) => p.id), [aid, pid]);
    r = await fetch(base + '/api/v1/social/profiles/amina');
    j = await r.json(); assert.equal(j.data.followers, 1);
    r = await fetch(base + '/api/v1/social/feed');
    j = await r.json(); assert.equal(j.data.length, 2);
    r = await fetch(base + '/api/v1/social/profiles/personne');
    assert.equal(r.status, 404);
    r = await fetch(base + '/api/v1/info');
    j = await r.json(); assert.equal(j.data.version, '0.3.0');
    assert.ok(j.data.modules.some((m) => m.id === 'social') && j.data.modules.some((m) => m.id === 'suite'));
  } finally {
    await new Promise((resolve) => app.server.close(resolve));
    app.close();
  }
});
