// AYIN SOCIAL — micro-reseau local (profils, publications, abonnements, mentions j'aime).
// Stockage SQLite local. Aucune federation, aucun message prive, aucune image.

const HANDLE_RE = /^[a-z0-9_]{3,24}$/;
const MAX_POST = 500;

export class SocialError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function hid(value) {
  return String(value ?? '').trim().toLowerCase();
}

function checkHandle(handle) {
  if (!HANDLE_RE.test(handle)) {
    throw new SocialError(400, 'INVALID_HANDLE', "Identifiant invalide : 3 a 24 caracteres, lettres minuscules, chiffres ou tiret bas uniquement.");
  }
}

export class Social {
  constructor(db) {
    this.db = db;
    db.exec(`CREATE TABLE IF NOT EXISTS profiles (
      handle TEXT PRIMARY KEY,
      display_name TEXT NOT NULL,
      created_at TEXT NOT NULL
    )`);
    db.exec(`CREATE TABLE IF NOT EXISTS posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      handle TEXT NOT NULL,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL,
      likes INTEGER NOT NULL DEFAULT 0
    )`);
    db.exec(`CREATE TABLE IF NOT EXISTS post_likes (
      post_id INTEGER NOT NULL,
      handle TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (post_id, handle)
    )`);
    db.exec(`CREATE TABLE IF NOT EXISTS follows (
      follower TEXT NOT NULL,
      followee TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (follower, followee)
    )`);
    this.stmtProfile = db.prepare('SELECT handle, display_name, created_at FROM profiles WHERE handle = ?');
    this.stmtCreateProfile = db.prepare('INSERT INTO profiles (handle, display_name, created_at) VALUES (?, ?, ?)');
    this.stmtProfiles = db.prepare(`SELECT pr.handle, pr.display_name, pr.created_at,
      (SELECT COUNT(*) FROM posts p WHERE p.handle = pr.handle) AS posts,
      (SELECT COUNT(*) FROM follows f WHERE f.followee = pr.handle) AS followers,
      (SELECT COUNT(*) FROM follows f WHERE f.follower = pr.handle) AS following
      FROM profiles pr ORDER BY pr.created_at DESC LIMIT ?`);
    this.stmtProfileStats = db.prepare(`SELECT
      (SELECT COUNT(*) FROM posts WHERE handle = ?) AS posts,
      (SELECT COUNT(*) FROM follows WHERE followee = ?) AS followers,
      (SELECT COUNT(*) FROM follows WHERE follower = ?) AS following`);
    this.stmtCreatePost = db.prepare('INSERT INTO posts (handle, body, created_at) VALUES (?, ?, ?)');
    this.stmtPost = db.prepare('SELECT id, handle, body, created_at, likes FROM posts WHERE id = ?');
    this.stmtIncLikes = db.prepare('UPDATE posts SET likes = likes + 1 WHERE id = ?');
    this.stmtAddLike = db.prepare('INSERT OR IGNORE INTO post_likes (post_id, handle, created_at) VALUES (?, ?, ?)');
    this.stmtLikeCheck = db.prepare('SELECT 1 AS v FROM post_likes WHERE post_id = ? AND handle = ?');
    this.stmtFollow = db.prepare('INSERT OR IGNORE INTO follows (follower, followee, created_at) VALUES (?, ?, ?)');
    this.stmtFeedAll = db.prepare(`SELECT p.id, p.handle, pr.display_name, p.body, p.created_at, p.likes
      FROM posts p JOIN profiles pr ON pr.handle = p.handle ORDER BY p.id DESC LIMIT ?`);
    this.stmtFeedFor = db.prepare(`SELECT p.id, p.handle, pr.display_name, p.body, p.created_at, p.likes
      FROM posts p JOIN profiles pr ON pr.handle = p.handle
      WHERE p.handle = ? OR p.handle IN (SELECT followee FROM follows WHERE follower = ?)
      ORDER BY p.id DESC LIMIT ?`);
  }

  requireProfile(handle) {
    const h = hid(handle);
    checkHandle(h);
    const row = this.stmtProfile.get(h);
    if (!row) throw new SocialError(404, 'PROFILE_NOT_FOUND', "Profil introuvable. Creez d'abord un profil avec cet identifiant.");
    return row;
  }

  createProfile(rawHandle, displayName) {
    const handle = hid(rawHandle);
    checkHandle(handle);
    const name = String(displayName ?? '').trim().replace(/\s+/g, ' ');
    if (name.length < 1 || name.length > 60) throw new SocialError(400, 'INVALID_DISPLAY_NAME', 'Le nom affiche doit faire entre 1 et 60 caracteres.');
    if (this.stmtProfile.get(handle)) throw new SocialError(409, 'HANDLE_TAKEN', 'Cet identifiant est deja utilise.');
    this.stmtCreateProfile.run(handle, name, new Date().toISOString());
    return this.stmtProfile.get(handle);
  }

  profile(handle) {
    const row = this.requireProfile(handle);
    const stats = this.stmtProfileStats.get(row.handle, row.handle, row.handle);
    return { ...row, posts: stats.posts, followers: stats.followers, following: stats.following };
  }

  listProfiles(limit = 50) {
    const lim = Math.max(1, Math.min(100, Number(limit) || 50));
    return this.stmtProfiles.all(lim);
  }

  getPost(id, viewer = null) {
    const row = this.stmtPost.get(Number(id));
    if (!row) throw new SocialError(404, 'POST_NOT_FOUND', 'Publication introuvable.');
    const liked = viewer ? !!this.stmtLikeCheck.get(row.id, hid(viewer)) : false;
    return { ...row, liked };
  }

  createPost(rawHandle, body) {
    const profile = this.requireProfile(rawHandle);
    const text = String(body ?? '').trim();
    if (!text) throw new SocialError(400, 'EMPTY_POST', 'Une publication ne peut pas etre vide.');
    if ([...text].length > MAX_POST) throw new SocialError(400, 'POST_TOO_LONG', 'La publication depasse ' + MAX_POST + ' caracteres.');
    const info = this.stmtCreatePost.run(profile.handle, text, new Date().toISOString());
    return this.getPost(Number(info.lastInsertRowid), profile.handle);
  }

  like(postId, rawHandle) {
    const profile = this.requireProfile(rawHandle);
    const id = Number(postId);
    if (!Number.isInteger(id) || id < 1) throw new SocialError(400, 'INVALID_POST_ID', 'Identifiant de publication invalide.');
    const post = this.stmtPost.get(id);
    if (!post) throw new SocialError(404, 'POST_NOT_FOUND', 'Publication introuvable.');
    const info = this.stmtAddLike.run(id, profile.handle, new Date().toISOString());
    if (Number(info.changes) > 0) this.stmtIncLikes.run(id);
    const fresh = this.stmtPost.get(id);
    return { post_id: id, likes: fresh.likes, liked: true };
  }

  follow(rawFollower, rawFollowee) {
    const follower = this.requireProfile(rawFollower).handle;
    const followee = hid(rawFollowee);
    checkHandle(followee);
    if (follower === followee) throw new SocialError(400, 'SELF_FOLLOW', 'Vous ne pouvez pas vous abonner a votre propre profil.');
    this.requireProfile(followee);
    this.stmtFollow.run(follower, followee, new Date().toISOString());
    return { follower, followee, following: true };
  }

  feed({ handle = null, limit = 50 } = {}) {
    const lim = Math.max(1, Math.min(100, Number(limit) || 50));
    let viewer = null;
    let rows;
    if (handle) {
      viewer = this.requireProfile(handle).handle;
      rows = this.stmtFeedFor.all(viewer, viewer, lim);
    } else {
      rows = this.stmtFeedAll.all(lim);
    }
    return rows.map((r) => ({ ...r, liked: viewer ? !!this.stmtLikeCheck.get(r.id, viewer) : false }));
  }
}
