'use strict';
const express = require('express');
const multer = require('multer');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

/* ---------- config ---------- */
const PORT = Number(process.env.PORT) || 3000;
const ADMIN_USER = process.env.ADMIN_USER || 'admin';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const SESSION_SECRET = process.env.SESSION_SECRET || '';
const PROD = process.env.NODE_ENV === 'production';
const MAX_MB = Number(process.env.MAX_UPLOAD_MB) || 500;

if (ADMIN_PASSWORD.length < 10 || ADMIN_PASSWORD.startsWith('change-me') ||
    SESSION_SECRET.length < 24 || SESSION_SECRET.startsWith('change-me')) {
  console.error('\nSet a real ADMIN_PASSWORD (10+ chars) and SESSION_SECRET (24+ chars) in .env.');
  console.error('Copy .env.example to .env and edit it, then start again.\n');
  process.exit(1);
}

const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, 'data');
const DB_FILE = path.join(DATA_DIR, 'games.json');
const COVER_DIR = path.join(ROOT, 'storage', 'uploads', 'covers');
const PKG_DIR = path.join(ROOT, 'storage', 'uploads', 'packages');
[DATA_DIR, COVER_DIR, PKG_DIR].forEach(d => fs.mkdirSync(d, { recursive: true }));
if (!fs.existsSync(DB_FILE)) fs.copyFileSync(path.join(DATA_DIR, 'seed.json'), DB_FILE);

/* ---------- storage ---------- */
function loadGames() {
  try { return JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); } catch { return []; }
}
function saveGames(games) {
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(games, null, 2));
  fs.renameSync(tmp, DB_FILE);
}
const rm = (dir, name) => { if (name) fs.unlink(path.join(dir, path.basename(name)), () => {}); };

const publicGame = g => ({
  id: g.id, title: g.title, platform: g.platform, genre: g.genre,
  description: g.description, version: g.version, size: g.size,
  rating: g.rating, featured: g.featured, downloads: g.downloads,
  cover: g.cover ? '/media/covers/' + g.cover : '',
  hasDownload: Boolean(g.file || g.externalUrl),
  fileType: g.fileName ? path.extname(g.fileName).slice(1).toUpperCase() : (g.externalUrl ? 'LINK' : ''),
  createdAt: g.createdAt
});
const adminGame = g => ({ ...publicGame(g), externalUrl: g.externalUrl || '', fileName: g.fileName || '' });

/* ---------- auth (signed cookie, no extra deps) ---------- */
const sign = p => crypto.createHmac('sha256', SESSION_SECRET).update(p).digest('base64url');
function makeToken() {
  const p = Buffer.from(JSON.stringify({ u: ADMIN_USER, exp: Date.now() + 8 * 3600 * 1000 })).toString('base64url');
  return p + '.' + sign(p);
}
function readToken(t) {
  if (!t) return null;
  const [p, s] = t.split('.');
  if (!p || !s) return null;
  const a = Buffer.from(s), b = Buffer.from(sign(p));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const d = JSON.parse(Buffer.from(p, 'base64url').toString());
    return d.exp > Date.now() ? d : null;
  } catch { return null; }
}
const hash = v => crypto.createHash('sha256').update(String(v)).digest();
const safeEq = (a, b) => crypto.timingSafeEqual(hash(a), hash(b));
function getCookie(req, name) {
  const m = (req.headers.cookie || '').split(';').map(s => s.trim()).find(s => s.startsWith(name + '='));
  return m ? decodeURIComponent(m.slice(name.length + 1)) : '';
}
function requireAdmin(req, res, next) {
  if (!readToken(getCookie(req, 'nx_admin'))) return res.status(401).json({ error: 'Sign in required.' });
  if (req.method !== 'GET' && req.headers['x-requested-with'] !== 'nexora')
    return res.status(403).json({ error: 'Blocked request.' });
  next();
}
const attempts = new Map();
function limitLogin(req, res, next) {
  const ip = req.ip, now = Date.now();
  const a = attempts.get(ip);
  if (a && a.reset > now && a.count >= 8)
    return res.status(429).json({ error: 'Too many attempts. Try again in 15 minutes.' });
  if (!a || a.reset <= now) attempts.set(ip, { count: 0, reset: now + 15 * 60 * 1000 });
  next();
}

/* ---------- uploads ---------- */
const COVER_EXT = ['.jpg', '.jpeg', '.png', '.webp'];
const PKG_EXT = ['.apk', '.exe', '.msi', '.zip'];
const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, file.fieldname === 'cover' ? COVER_DIR : PKG_DIR),
    filename: (req, file, cb) =>
      cb(null, crypto.randomBytes(16).toString('hex') + path.extname(file.originalname).toLowerCase())
  }),
  limits: { fileSize: MAX_MB * 1024 * 1024, files: 2 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const ok = file.fieldname === 'cover' ? COVER_EXT : file.fieldname === 'package' ? PKG_EXT : null;
    if (!ok || !ok.includes(ext)) {
      return cb(new Error(file.fieldname === 'cover'
        ? 'Cover must be JPG, PNG or WEBP.' : 'Package must be APK, EXE, MSI or ZIP.'));
    }
    cb(null, true);
  }
}).fields([{ name: 'cover', maxCount: 1 }, { name: 'package', maxCount: 1 }]);

const handleUpload = (req, res, next) => upload(req, res, err => {
  if (!err) return next();
  const msg = err.code === 'LIMIT_FILE_SIZE' ? `File is larger than ${MAX_MB} MB.` : err.message;
  res.status(400).json({ error: msg });
});
const discard = files => Object.values(files || {}).flat().forEach(f => fs.unlink(f.path, () => {}));
const fmtSize = b => b >= 1073741824 ? (b / 1073741824).toFixed(2) + ' GB'
  : b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';

function readFields(body) {
  const title = String(body.title || '').trim();
  const platform = String(body.platform || '');
  const rating = Math.min(5, Math.max(0, Number(body.rating) || 0));
  const externalUrl = String(body.externalUrl || '').trim();
  let error = '';
  if (!title || title.length > 80) error = 'Title is required (max 80 characters).';
  else if (!['pc', 'android'].includes(platform)) error = 'Choose PC or Android.';
  else if (externalUrl && !/^https?:\/\/\S+$/i.test(externalUrl)) error = 'Download link must start with http:// or https://';
  return {
    error,
    values: {
      title, platform, rating,
      genre: String(body.genre || '').trim().slice(0, 30) || 'Other',
      description: String(body.description || '').trim().slice(0, 1000),
      version: String(body.version || '').trim().slice(0, 20),
      featured: body.featured === 'true' || body.featured === 'on',
      externalUrl
    }
  };
}

/* ---------- app ---------- */
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'same-origin',
    'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'self'; connect-src 'self'; frame-ancestors 'none'"
  });
  next();
});
app.use(express.json({ limit: '50kb' }));

/* public API */
app.get('/api/games', (req, res) => {
  const { platform, genre, q, featured, sort } = req.query;
  let list = loadGames();
  if (platform === 'pc' || platform === 'android') list = list.filter(g => g.platform === platform);
  if (genre) list = list.filter(g => g.genre.toLowerCase() === String(genre).toLowerCase());
  if (featured === 'true') list = list.filter(g => g.featured);
  if (q) {
    const s = String(q).toLowerCase();
    list = list.filter(g => (g.title + ' ' + g.genre + ' ' + g.description).toLowerCase().includes(s));
  }
  const sorters = {
    popular: (a, b) => b.downloads - a.downloads,
    rating: (a, b) => b.rating - a.rating,
    title: (a, b) => a.title.localeCompare(b.title),
    newest: (a, b) => b.createdAt.localeCompare(a.createdAt)
  };
  list.sort(sorters[sort] || sorters.newest);
  res.json(list.map(publicGame));
});
app.get('/api/genres', (req, res) => {
  res.json([...new Set(loadGames().map(g => g.genre))].sort());
});
app.get('/download/:id', (req, res) => {
  const games = loadGames();
  const g = games.find(x => x.id === req.params.id);
  if (!g || !(g.file || g.externalUrl)) return res.status(404).send('Download not available.');
  g.downloads = (g.downloads || 0) + 1;
  saveGames(games);
  if (g.file) return res.download(path.join(PKG_DIR, path.basename(g.file)), g.fileName || g.file);
  res.redirect(g.externalUrl);
});
app.use('/media/covers', express.static(COVER_DIR, { maxAge: '7d', index: false }));

/* admin API */
app.post('/api/admin/login', limitLogin, (req, res) => {
  const { username, password } = req.body || {};
  const ok = safeEq(username || '', ADMIN_USER) & safeEq(password || '', ADMIN_PASSWORD);
  if (!ok) {
    attempts.get(req.ip).count++;
    return res.status(401).json({ error: 'Wrong username or password.' });
  }
  attempts.delete(req.ip);
  res.cookie('nx_admin', makeToken(), { httpOnly: true, sameSite: 'strict', secure: PROD, maxAge: 8 * 3600 * 1000, path: '/' });
  res.json({ ok: true });
});
app.post('/api/admin/logout', (req, res) => { res.clearCookie('nx_admin', { path: '/' }); res.json({ ok: true }); });
app.get('/api/admin/me', requireAdmin, (req, res) => res.json({ user: ADMIN_USER }));
app.get('/api/admin/games', requireAdmin, (req, res) => res.json(loadGames().map(adminGame)));

app.post('/api/admin/games', requireAdmin, handleUpload, (req, res) => {
  const { error, values } = readFields(req.body);
  if (error) { discard(req.files); return res.status(400).json({ error }); }
  const cover = req.files?.cover?.[0], pkg = req.files?.package?.[0];
  const game = {
    id: crypto.randomUUID(), ...values, downloads: 0,
    cover: cover ? cover.filename : '',
    file: pkg ? pkg.filename : '', fileName: pkg ? pkg.originalname.replace(/[^\w.\- ]/g, '_') : '',
    size: pkg ? fmtSize(pkg.size) : '',
    createdAt: new Date().toISOString()
  };
  const games = loadGames();
  games.push(game);
  saveGames(games);
  res.status(201).json(adminGame(game));
});

app.put('/api/admin/games/:id', requireAdmin, handleUpload, (req, res) => {
  const games = loadGames();
  const g = games.find(x => x.id === req.params.id);
  if (!g) { discard(req.files); return res.status(404).json({ error: 'Game not found.' }); }
  const { error, values } = readFields(req.body);
  if (error) { discard(req.files); return res.status(400).json({ error }); }
  Object.assign(g, values);
  const cover = req.files?.cover?.[0], pkg = req.files?.package?.[0];
  if (cover || req.body.removeCover === 'true') { rm(COVER_DIR, g.cover); g.cover = cover ? cover.filename : ''; }
  if (pkg || req.body.removePackage === 'true') {
    rm(PKG_DIR, g.file);
    g.file = pkg ? pkg.filename : '';
    g.fileName = pkg ? pkg.originalname.replace(/[^\w.\- ]/g, '_') : '';
    g.size = pkg ? fmtSize(pkg.size) : '';
  }
  saveGames(games);
  res.json(adminGame(g));
});

app.delete('/api/admin/games/:id', requireAdmin, (req, res) => {
  const games = loadGames();
  const i = games.findIndex(x => x.id === req.params.id);
  if (i === -1) return res.status(404).json({ error: 'Game not found.' });
  const [g] = games.splice(i, 1);
  rm(COVER_DIR, g.cover); rm(PKG_DIR, g.file);
  saveGames(games);
  res.json({ ok: true });
});

/* pages */
app.get('/admin', (req, res) => res.sendFile(path.join(ROOT, 'public', 'admin.html')));
app.use(express.static(path.join(ROOT, 'public'), { extensions: ['html'] }));
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));
app.use((err, req, res, next) => { console.error(err); res.status(500).json({ error: 'Server error.' }); });

app.listen(PORT, () => {
  console.log(`Nexora Games running at http://localhost:${PORT}`);
  console.log(`Admin dashboard:        http://localhost:${PORT}/admin`);
});
