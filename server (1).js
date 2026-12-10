const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'change-me';
const ADSENSE_CLIENT = process.env.ADSENSE_CLIENT || ''; // e.g. ca-pub-1234567890123456
const SITE_NAME = process.env.SITE_NAME || 'Naija News TV';
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'posts.json');

fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(DATA_FILE)) {
  const now = Date.now();
  fs.writeFileSync(DATA_FILE, JSON.stringify([
    { id: 'welcome', title: 'Welcome to your new newsroom', category: 'Top Stories', breaking: true,
      summary: 'Log in at /admin.html to replace this story with your own reporting.',
      body: 'This is a sample story.\n\nOpen /admin.html, sign in with your admin password, and publish your first article. Add an image link, mark stories as breaking, and they appear in the live ticker.',
      imageUrl: '', createdAt: now }
  ], null, 2));
}
const readPosts = () => JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
const writePosts = (p) => fs.writeFileSync(DATA_FILE, JSON.stringify(p, null, 2));

const tokens = new Set();
const authed = (req, res, next) => {
  const t = (req.headers.authorization || '').replace('Bearer ', '');
  if (!tokens.has(t)) return res.status(401).json({ error: 'Sign in first.' });
  next();
};

app.use(express.json({ limit: '200kb' }));

app.get('/config.js', (req, res) => {
  res.type('application/javascript').send(
    `window.CONFIG=${JSON.stringify({ siteName: SITE_NAME, adsenseClient: ADSENSE_CLIENT })};`);
});
app.get('/ads.txt', (req, res) => {
  const pub = ADSENSE_CLIENT.replace('ca-pub-', 'pub-');
  res.type('text/plain').send(pub ? `google.com, ${pub}, DIRECT, f08c47fec0942fa0\n` : '');
});
app.get('/api/posts', (req, res) => {
  res.json(readPosts().sort((a, b) => b.createdAt - a.createdAt));
});
app.post('/api/login', (req, res) => {
  const a = Buffer.from(String(req.body.password || ''));
  const b = Buffer.from(ADMIN_PASSWORD);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b))
    return res.status(401).json({ error: 'Wrong password.' });
  const t = crypto.randomBytes(24).toString('hex');
  tokens.add(t);
  res.json({ token: t });
});
app.post('/api/posts', authed, (req, res) => {
  const { title, summary, body, category, imageUrl, breaking } = req.body;
  if (!title || !body) return res.status(400).json({ error: 'Title and story are required.' });
  const posts = readPosts();
  const post = { id: crypto.randomBytes(5).toString('hex'), title: String(title).slice(0, 200),
    summary: String(summary || '').slice(0, 400), body: String(body).slice(0, 40000),
    category: String(category || 'News').slice(0, 40), imageUrl: String(imageUrl || '').slice(0, 500),
    breaking: !!breaking, createdAt: Date.now() };
  posts.push(post);
  writePosts(posts);
  res.json(post);
});
app.delete('/api/posts/:id', authed, (req, res) => {
  writePosts(readPosts().filter(p => p.id !== req.params.id));
  res.json({ ok: true });
});

app.use(express.static(path.join(__dirname, 'public')));
app.listen(PORT, () => console.log('Listening on ' + PORT));
