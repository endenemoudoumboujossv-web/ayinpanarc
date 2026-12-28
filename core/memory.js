// AYIN MEMORY — memoire persistante V1 : SQLite + recherche par mots-cles.
// pgvector (recherche vectorielle) est prevu en V2 derriere la meme interface.

const STOPWORDS = new Set([
  'les', 'des', 'une', 'pour', 'dans', 'avec', 'sans', 'sur', 'pas', 'que', 'qui', 'quoi', 'mais', 'est', 'sont',
  'mon', 'mes', 'ton', 'tes', 'ses', 'son', 'sa', 'leur', 'the', 'and', 'for', 'with', 'from', 'this', 'that', 'you',
  'nous', 'vous', 'elle', 'ils', 'elles', 'tout', 'tous', 'toute', 'toutes', 'plus', 'moins', 'comme', 'aux', 'par'
]);

export function tokenize(text) {
  return String(text ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 2 && !STOPWORDS.has(t));
}

export class Memory {
  constructor(db) {
    this.db = db;
    db.exec(`CREATE TABLE IF NOT EXISTS memories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      content TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'note',
      tags TEXT NOT NULL DEFAULT '',
      importance INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    )`);
    db.exec(`CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL
    )`);
    this.stmtRemember = db.prepare('INSERT INTO memories (content, kind, tags, importance, created_at) VALUES (?, ?, ?, ?, ?)');
    this.stmtGet = db.prepare('SELECT * FROM memories WHERE id = ?');
    this.stmtAll = db.prepare('SELECT * FROM memories ORDER BY id DESC LIMIT ?');
    this.stmtForget = db.prepare('DELETE FROM memories WHERE id = ?');
    this.stmtAddMsg = db.prepare('INSERT INTO messages (role, content, created_at) VALUES (?, ?, ?)');
    this.stmtHistory = db.prepare('SELECT role, content, created_at FROM messages ORDER BY id DESC LIMIT ?');
  }

  remember(content, { kind = 'note', tags = [], importance = 1 } = {}) {
    const text = String(content ?? '').trim();
    if (!text) throw new Error('Memoire vide refusee.');
    const tagText = Array.isArray(tags) ? tags.join(',') : String(tags ?? '');
    const created = new Date().toISOString();
    const info = this.stmtRemember.run(text, kind, tagText, Math.max(1, Math.min(5, Number(importance) || 1)), created);
    return { id: Number(info.lastInsertRowid), content: text, kind, tags: tagText, importance: Number(importance) || 1, created_at: created };
  }

  list(limit = 50) {
    return this.stmtAll.all(Math.max(1, Math.min(200, Number(limit) || 50)));
  }

  forget(id) {
    const info = this.stmtForget.run(Number(id));
    return { deleted: Number(info.changes) };
  }

  recall(query, limit = 5) {
    const q = new Set(tokenize(query));
    if (q.size === 0) return [];
    const rows = this.db.prepare('SELECT * FROM memories ORDER BY importance DESC, id DESC LIMIT 1000').all();
    const scored = [];
    for (const row of rows) {
      const tokens = tokenize(`${row.content} ${row.tags} ${row.kind}`);
      let hits = 0;
      const seen = new Set();
      for (const t of tokens) {
        if (q.has(t) && !seen.has(t)) { seen.add(t); hits += 1; }
      }
      if (hits === 0) continue;
      const score = (hits / Math.sqrt(Math.max(1, new Set(tokens).size))) * (1 + (row.importance - 1) * 0.1);
      scored.push({ ...row, score: Number(score.toFixed(4)) });
    }
    scored.sort((a, b) => b.score - a.score || b.id - a.id);
    return scored.slice(0, Math.max(1, Math.min(50, Number(limit) || 5)));
  }

  addMessage(role, content) {
    const info = this.stmtAddMsg.run(role, String(content ?? ''), new Date().toISOString());
    return Number(info.lastInsertRowid);
  }

  history(limit = 20) {
    return this.stmtHistory.all(Math.max(1, Math.min(200, Number(limit) || 20))).reverse();
  }
}
