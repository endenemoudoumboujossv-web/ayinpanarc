// Journal de preuves append-only avec chaine de hachage SHA-256.
import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';

export function openDatabase(path = ':memory:') {
  const db = new DatabaseSync(path);
  try { db.exec('PRAGMA journal_mode = WAL;'); } catch { /* memoire */ }
  return db;
}

function sha256(text) {
  return createHash('sha256').update(text).digest('hex');
}

export class AuditLog {
  constructor(db) {
    this.db = db;
    db.exec(`CREATE TABLE IF NOT EXISTS audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ts TEXT NOT NULL,
      actor TEXT NOT NULL,
      action TEXT NOT NULL,
      subject TEXT,
      detail TEXT,
      prev_hash TEXT NOT NULL,
      hash TEXT NOT NULL
    )`);
    this.prepare();
  }

  prepare() {
    this.stmtPrev = this.db.prepare('SELECT hash FROM audit_log ORDER BY id DESC LIMIT 1');
    this.stmtInsert = this.db.prepare('INSERT INTO audit_log (ts, actor, action, subject, detail, prev_hash, hash) VALUES (?, ?, ?, ?, ?, ?, ?)');
    this.stmtList = this.db.prepare('SELECT id, ts, actor, action, subject, detail, prev_hash, hash FROM audit_log ORDER BY id DESC LIMIT ?');
    this.stmtAll = this.db.prepare('SELECT id, ts, actor, action, subject, detail, prev_hash, hash FROM audit_log ORDER BY id ASC');
  }

  append({ actor = 'system', action, subject = null, detail = null }) {
    if (!action) throw new Error('action obligatoire');
    const ts = new Date().toISOString();
    const prev = this.stmtPrev.get();
    const prevHash = prev ? prev.hash : 'GENESIS';
    const hash = sha256([prevHash, ts, actor, action, subject ?? '', detail ?? ''].join('|'));
    const info = this.stmtInsert.run(ts, actor, action, subject, detail, prevHash, hash);
    return { id: Number(info.lastInsertRowid), ts, actor, action, subject, detail, prev_hash: prevHash, hash };
  }

  list(limit = 50) {
    return this.stmtList.all(Math.max(1, Math.min(500, Number(limit) || 50)));
  }

  verify() {
    const rows = this.stmtAll.all();
    let prevHash = 'GENESIS';
    for (const row of rows) {
      const expected = sha256([prevHash, row.ts, row.actor, row.action, row.subject ?? '', row.detail ?? ''].join('|'));
      if (row.prev_hash !== prevHash || row.hash !== expected) {
        return { ok: false, count: rows.length, brokenAt: row.id };
      }
      prevHash = row.hash;
    }
    return { ok: true, count: rows.length, lastHash: prevHash };
  }
}
