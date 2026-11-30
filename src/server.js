const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cookieSession = require('cookie-session');
const config = require('./config');
require('./db'); // inisialisasi skema & seed
const api = require('./routes/api');

const app = express();
if (config.trustProxy) app.set('trust proxy', 1);

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      imgSrc: ["'self'", 'data:', 'blob:'],
      scriptSrc: ["'self'", "'unsafe-inline'"], // halaman cetak memakai onclick inline
      scriptSrcAttr: ["'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
    },
  },
}));
app.use(express.json({ limit: '1mb' }));
app.use(cookieSession({
  name: 'sibiru',
  keys: [config.sessionSecret],
  maxAge: 12 * 60 * 60 * 1000, // 12 jam
  httpOnly: true,
  sameSite: 'lax',
  secure: config.isProd && config.trustProxy,
}));

app.get('/healthz', (req, res) => res.json({ ok: true }));
app.use('/api', api);
app.use(express.static(path.join(__dirname, '..', 'public'), { maxAge: config.isProd ? '1h' : 0 }));
app.get('*', (req, res) => res.sendFile(path.join(__dirname, '..', 'public', 'index.html')));

app.listen(config.port, () => console.log(`Si-Biru berjalan di http://localhost:${config.port}`));
