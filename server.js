// ============================================================
//  سرور آکادمی کسب و کار شهمیر حبیبی — ابزار عارضه‌یابی گلوگاه‌های فروش
//  بدون نیاز به هیچ پکیجی (فقط Node.js داخلی)
//  اجرا:  node server.js   |   پورت پیش‌فرض: 3000
// ============================================================
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'shahmir1404'; // ⚠️ حتماً تغییر دهید
const DATA_FILE = path.join(__dirname, 'data.json');
const SETTINGS_FILE = path.join(__dirname, 'settings.json');
const UPLOADS_DIR = path.join(__dirname, 'uploads');
const ROOT = __dirname;
const ADMIN_ONLY = process.env.ADMIN_ONLY === '1';

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

if (ADMIN_PASSWORD === 'shahmir1404') {
  console.log('⚠️  هشدار: رمز پیش‌فرض پنل مدیریت استفاده شده است. برای امنیت، متغیر محیطی ADMIN_PASSWORD را تنظیم کنید.');
}

const sessions = new Set();

const DEFAULT_SETTINGS = {
  logoUrl: '/logo.png',
  musicUrl: '',
  voiceUrl: '',
  voiceTitle: 'پیام صوتی تحلیل و راهنمای شما',
  voiceDesc: 'برای درک بهتر نتایج عارضه‌یابی و گام‌های بعدی، این پیام صوتی را گوش دهید.',
  instagramUrl: '',
  videoUrl: '',
  videoTitle: 'معرفی همایش تفکر در حرکت — آکادمی کسب و کار شهمیر حبیبی',
  seminarPhone: '',
  showUrgency: true,
  urgencyText: 'ظرفیت ثبت‌نام همایش تفکر در حرکت محدود است — اولویت با ثبت‌نام‌های زودتر'
};

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.gif': 'image/gif',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.flac': 'audio/flac',
  '.opus': 'audio/opus',
  '.webm': 'audio/webm',
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.mov': 'video/quicktime',
  '.mkv': 'video/x-matroska',
  '.jfif': 'image/jpeg'
};

function normalizePhone(raw) {
  let s = String(raw || '')
    .replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[\s\-()]/g, '');
  if (s.startsWith('+98')) s = '0' + s.slice(3);
  else if (s.startsWith('0098')) s = '0' + s.slice(4);
  else if (s.startsWith('98') && s.length === 12) s = '0' + s.slice(2);
  else if (/^9\d{9}$/.test(s)) s = '0' + s;
  return s.slice(0, 20);
}

function readData() {
  try { const d = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); return Array.isArray(d) ? d : []; }
  catch (e) { return []; }
}
function writeData(d) { fs.writeFileSync(DATA_FILE, JSON.stringify(d, null, 2), 'utf8'); }

function readSettings() {
  try {
    const s = JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8'));
    return { ...DEFAULT_SETTINGS, ...(s && typeof s === 'object' ? s : {}) };
  } catch (e) {
    return { ...DEFAULT_SETTINGS };
  }
}
function publicSettings() {
  const s = readSettings();
  const { adminPassword, apiKey, ...pub } = s;
  return pub;
}
function getApiKey() {
  const s = readSettings();
  if (!s.apiKey) {
    s.apiKey = 'sh_' + crypto.randomBytes(20).toString('hex');
    writeSettings(s);
  }
  return s.apiKey;
}
function getAdminPassword() {
  const s = readSettings();
  return s.adminPassword || ADMIN_PASSWORD;
}
function writeSettings(s) {
  const merged = { ...DEFAULT_SETTINGS, ...s };
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify(merged, null, 2), 'utf8');
  return merged;
}

function json(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}

function serveFile(req, res, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('یافت نشد');
    }
    const contentType = MIME[ext] || 'application/octet-stream';
    const range = req.headers.range;
    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
      if (isNaN(start) || isNaN(end) || start >= stat.size || end >= stat.size) {
        res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
        return res.end();
      }
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${stat.size}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': end - start + 1,
        'Content-Type': contentType
      });
      fs.createReadStream(filePath, { start, end }).pipe(res);
    } else {
      res.writeHead(200, {
        'Content-Length': stat.size,
        'Content-Type': contentType,
        'Accept-Ranges': 'bytes'
      });
      fs.createReadStream(filePath).pipe(res);
    }
  });
}

function parseBody(req, cb) {
  let size = 0; const chunks = [];
  req.on('data', c => { size += c.length; if (size > 2e6) req.destroy(); chunks.push(c); });
  req.on('end', () => { try { cb(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch (e) { cb({}); } });
}

function getReportFontCss() {
  const fontsDir = path.join(ROOT, 'fonts');
  const specs = [
    { weight: 400, names: ['Dana-Regular.woff2', 'Dana-Regular.woff', 'Dana-Regular.ttf', 'DanaVF.woff2', 'DanaVF.ttf'] },
    { weight: 700, names: ['Dana-Bold.woff2', 'Dana-Bold.woff', 'Dana-Bold.ttf', 'DanaVF.woff2', 'DanaVF.ttf'] }
  ];
  const fmtMap = { '.woff2': ['font/woff2', 'woff2'], '.woff': ['font/woff', 'woff'], '.ttf': ['font/ttf', 'truetype'] };
  let css = '';
  for (const sp of specs) {
    let embedded = false;
    for (const name of sp.names) {
      const fp = path.join(fontsDir, name);
      if (fs.existsSync(fp)) {
        try {
          const ext = path.extname(name).toLowerCase();
          const [mime, fmt] = fmtMap[ext] || ['font/ttf', 'truetype'];
          const b64 = fs.readFileSync(fp).toString('base64');
          css += `@font-face{font-family:'Dana';src:url('data:${mime};base64,${b64}') format('${fmt}');font-weight:${sp.weight};font-display:swap;}\n`;
          embedded = true;
          break;
        } catch (e) {}
      }
    }
    if (!embedded) {
      const wName = sp.weight === 700 ? 'Dana-Bold' : 'Dana-Regular';
      css += `@font-face{font-family:'Dana';src:url('/fonts/${wName}.woff2') format('woff2'),url('/fonts/${wName}.woff') format('woff'),url('/fonts/${wName}.ttf') format('truetype');font-weight:${sp.weight};font-display:swap;}\n`;
    }
  }
  return css;
}

function buildReportHtml(rec, settings) {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const stages = Array.isArray(rec.stageScores) ? [...rec.stageScores].sort((a, b) => (a.pct || 0) - (b.pct || 0)) : [];
  const overall = Number(rec.score) || 0;
  let statusText = 'سالم و پرسود', statusColor = '#4ade80';
  if (overall <= 45) { statusText = 'بحرانی — نیازمند اقدام فوری'; statusColor = '#f87171'; }
  else if (overall <= 65) { statusText = 'نیازمند توجه و اصلاح گلوگاه‌ها'; statusColor = '#fbbf24'; }
  else if (overall <= 82) { statusText = 'نسبتاً سالم — قابل بهینه‌سازی'; statusColor = '#4ade80'; }

  const channels = Array.isArray(rec.channels) && rec.channels.length ? rec.channels.join('، ') : 'ثبت نشده';
  const dateStr = new Date(rec.date || Date.now()).toLocaleDateString('fa-IR');

  const barsHtml = stages.map(st => {
    const pct = Number(st.pct) || 0;
    const col = pct <= 45 ? '#f87171' : pct <= 65 ? '#fbbf24' : pct <= 82 ? '#4ade80' : '#d4af37';
    return `<div class="bar-row">
      <div class="bar-lbl">${esc(st.icon || '')} ${esc(st.title || '')}</div>
      <div class="bar-track"><div class="bar-fill" style="width:${pct}%;background:${col}"></div></div>
      <div class="bar-pct">${pct}٪</div>
    </div>`;
  }).join('');

  const cardsHtml = stages.map((st, idx) => {
    const pct = Number(st.pct) || 0;
    const cls = pct <= 45 ? 'crit' : pct <= 65 ? 'warn' : 'ok';
    const badge = pct <= 45 ? '🔴 بحرانی' : pct <= 65 ? '🟠 نیازمند توجه' : pct <= 82 ? '🟢 قابل بهبود' : '✅ سالم';
    const causes = Array.isArray(st.causes) ? st.causes.map(c => `<li>${esc(c)}</li>`).join('') : '';
    const fixes = Array.isArray(st.fixes) ? st.fixes.map(f => `<li>${esc(f)}</li>`).join('') : '';
    return `<div class="b-card ${cls}">
      <div class="b-head">
        <div class="b-rank">${idx + 1}</div>
        <div class="b-title"><h3>${esc(st.icon || '')} ${esc(st.title || '')}</h3><span class="b-sev">${badge}</span></div>
        <div class="b-score">${pct}٪</div>
      </div>
      ${st.diagnosis ? `<p class="b-diag">${esc(st.diagnosis)}</p>` : ''}
      ${causes ? `<div class="box box-red"><b>🔍 علت‌های ریشه‌ای محتمل:</b><ul>${causes}</ul></div>` : ''}
      ${fixes ? `<div class="box box-gold"><b>🛠️ راهکارهای عملی پیشنهادی:</b><ul>${fixes}</ul></div>` : ''}
    </div>`;
  }).join('');

  return `<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>گزارش عارضه‌یابی فروش — ${esc(rec.bizName || rec.name)}</title>
<style>
  ${getReportFontCss()}
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:'Dana',Tahoma,Arial,sans-serif;background:#0a0a0c;color:#f5f1e3;line-height:1.9;padding:24px 16px 50px}
  .wrap{max-width:860px;margin:0 auto}
  .top-bar{display:flex;justify-content:flex-end;margin-bottom:14px}
  .print-btn{background:linear-gradient(135deg,#f0d98c,#d4af37,#a8842a);color:#1a1405;border:none;border-radius:10px;padding:10px 20px;font-weight:700;font-size:14px;cursor:pointer;font-family:inherit}
  .hero{background:linear-gradient(160deg,#181510,#0c0c0f);border:1.5px solid rgba(212,175,55,.45);border-radius:20px;padding:28px 24px;text-align:center;position:relative;overflow:hidden}
  .hero::before{content:"";position:absolute;top:0;right:0;left:0;height:4px;background:linear-gradient(90deg,transparent,#d4af37,transparent)}
  .brand{font-family:'Dana',Tahoma,Arial,sans-serif;color:#d4af37;font-size:14px;font-weight:700;letter-spacing:0}
  .hero h1{font-size:26px;margin:6px 0 8px;color:#f0d98c}
  .meta-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin-top:20px;text-align:right}
  .meta-item{background:rgba(255,255,255,.03);border:1px solid #2a2a30;border-radius:12px;padding:10px 14px}
  .meta-item small{display:block;font-size:11.5px;color:#a8a29e}
  .meta-item b{font-size:14px;color:#f5f1e3}
  .score-box{margin-top:20px;background:#141417;border:1.5px solid rgba(212,175,55,.35);border-radius:18px;padding:22px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:16px}
  .score-num{font-size:48px;font-weight:900;color:#f0d98c;line-height:1}
  .score-num span{font-size:14px;color:#a8a29e;font-weight:400;display:block;margin-top:4px}
  .score-status{display:inline-block;padding:5px 16px;border-radius:999px;font-weight:800;font-size:13.5px;border:1px solid currentColor}
  .section{background:#141417;border:1px solid #2a2a30;border-radius:18px;padding:22px;margin-top:18px}
  .section h2{font-size:18px;color:#f0d98c;margin-bottom:14px;border-bottom:1px solid #26262c;padding-bottom:8px}
  .bar-row{display:flex;align-items:center;gap:12px;margin:10px 0;font-size:13.5px}
  .bar-lbl{width:140px;font-weight:700;flex-shrink:0}
  .bar-track{flex:1;height:14px;background:#222226;border-radius:999px;overflow:hidden}
  .bar-fill{height:100%;border-radius:999px}
  .bar-pct{width:46px;text-align:left;font-weight:800;color:#f0d98c}
  .b-card{background:#19191d;border:1px solid #2a2a30;border-right:5px solid #f87171;border-radius:14px;padding:18px;margin-top:14px;break-inside:avoid}
  .b-card.warn{border-right-color:#fbbf24}
  .b-card.ok{border-right-color:#4ade80}
  .b-head{display:flex;align-items:center;gap:12px}
  .b-rank{width:30px;height:30px;border-radius:50%;background:#d4af37;color:#1a1405;font-weight:900;display:flex;align-items:center;justify-content:center;flex-shrink:0}
  .b-title{flex:1}
  .b-title h3{font-size:16px;color:#f5f1e3}
  .b-sev{font-size:12px;color:#a8a29e}
  .b-score{font-size:20px;font-weight:900;color:#f0d98c}
  .b-diag{font-size:14px;color:#e7e5e4;margin:10px 0}
  .box{border-radius:10px;padding:12px 14px;margin-top:10px;font-size:13.5px}
  .box b{display:block;margin-bottom:4px;color:#f0d98c}
  .box ul{padding-right:18px}
  .box li{margin:4px 0}
  .box-red{background:rgba(248,113,113,.07);border:1px solid rgba(248,113,113,.25)}
  .box-gold{background:rgba(212,175,55,.07);border:1px solid rgba(212,175,55,.3)}
  footer{text-align:center;color:#a8a29e;font-size:12.5px;margin-top:28px}
  footer b{color:#d4af37}
  @media print{
    body{background:#fff;color:#111;padding:0}
    .top-bar{display:none}
    .hero,.section,.score-box,.b-card,.meta-item{background:#fff!important;color:#111!important;border-color:#ccc!important}
    .hero h1,.section h2,.score-num,.b-score,.bar-pct,.b-title h3,.meta-item b,.box b{color:#111!important}
    .b-diag,.meta-item small,.b-sev{color:#444!important}
  }
</style>
</head>
<body>
<div class="wrap">
  <div class="top-bar"><button class="print-btn" onclick="window.print()">🖨️ چاپ / ذخیره به صورت PDF</button></div>
  <div class="hero">
    <div class="brand">آکادمی کسب و کار شهمیر حبیبی</div>
    <h1>گزارش اختصاصی عارضه‌یابی گلوگاه‌های فروش</h1>
    <div class="meta-grid">
      <div class="meta-item"><small>نام و نام خانوادگی</small><b>${esc(rec.name)}</b></div>
      <div class="meta-item"><small>نام کسب‌وکار</small><b>${esc(rec.bizName || '—')}</b></div>
      <div class="meta-item"><small>نوع کسب‌وکار</small><b>${esc(rec.bizType || '—')}</b></div>
      <div class="meta-item"><small>شماره تماس</small><b dir="ltr">${esc(rec.phone || '—')}</b></div>
      <div class="meta-item"><small>کانال‌های ارتباطی</small><b>${esc(channels)}</b></div>
      <div class="meta-item"><small>تاریخ گزارش</small><b>${dateStr}</b></div>
    </div>
  </div>

  <div class="score-box">
    <div>
      <div class="score-num">${overall}<span>امتیاز کل سلامت فروش از ۱۰۰</span></div>
    </div>
    <div style="text-align:left">
      <div class="score-status" style="color:${statusColor}">${statusText}</div>
      <div style="font-size:13.5px;color:#a8a29e;margin-top:8px">گلوگاه اصلی: <b style="color:#f0d98c">${esc(rec.bottleneck || '—')}</b></div>
    </div>
  </div>

  ${barsHtml ? `<div class="section"><h2>📊 خلاصه امتیاز مراحل فروش (از کم به زیاد)</h2>${barsHtml}</div>` : ''}
  ${cardsHtml ? `<div class="section"><h2>🚨 تحلیل کامل گلوگاه‌ها و راهکارهای عملی</h2>${cardsHtml}</div>` : ''}

  <footer>تهیه‌شده توسط سیستم عارضه‌یابی <b>آکادمی کسب و کار شهمیر حبیبی</b></footer>
</div>
</body>
</html>`;
}

function getCookie(req, name) {
  const h = req.headers.cookie || '';
  const m = h.match(new RegExp('(?:^|; )' + name + '=([^;]*)'));
  return m ? decodeURIComponent(m[1]) : null;
}
function getAuthToken(req, url) {
  const headerToken = req.headers['x-admin-token'];
  if (headerToken) return String(headerToken);
  const queryToken = url && url.searchParams ? url.searchParams.get('token') : null;
  if (queryToken) return String(queryToken);
  return getCookie(req, 'admin_token');
}
function isAuthed(req, url) { const t = getAuthToken(req, url); return !!(t && sessions.has(t)); }

function isApiKeyValid(req, url) {
  const key = getApiKey();
  const hKey = req.headers['x-api-key'];
  const auth = req.headers.authorization || '';
  const bearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  const qKey = url && url.searchParams ? url.searchParams.get('api_key') : '';
  const provided = String(hKey || bearer || qKey || '').trim();
  return !!(provided && provided === key);
}

function apiJson(res, code, obj) {
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-API-Key, Authorization'
  });
  res.end(JSON.stringify(obj));
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;

  if (ADMIN_ONLY) {
    const allowed = p === '/' || p === '/admin' || p.startsWith('/api/admin/') || p === '/api/settings' || p === '/logo.png' || p.startsWith('/fonts/') || p.startsWith('/uploads/');
    if (!allowed) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('یافت نشد'); }
    if (p === '/') return serveFile(req, res, path.join(ROOT, 'admin.html'));
  }

  // ---------- External API v1 (برای اتصال اپلیکیشن‌های دیگر با X-API-Key) ----------
  if (p.startsWith('/api/v1/')) {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, X-API-Key, Authorization'
      });
      return res.end();
    }
    if (!isApiKeyValid(req, url)) {
      return apiJson(res, 401, { ok: false, error: 'کلید API نامعتبر است. هدر X-API-Key را ارسال کنید.' });
    }

    if (p === '/api/v1/settings' && req.method === 'GET') {
      return apiJson(res, 200, { ok: true, settings: publicSettings() });
    }

    if (p === '/api/v1/stats' && req.method === 'GET') {
      const items = readData();
      const total = items.length;
      const registered = items.filter(x => x.consultRequested === true).length;
      const completed = items.filter(x => x.completed !== false).length;
      const avgScore = total ? Math.round(items.reduce((a, x) => a + (x.score || 0), 0) / total) : 0;
      const bottlenecks = {};
      items.forEach(x => { if (x.bottleneck) bottlenecks[x.bottleneck] = (bottlenecks[x.bottleneck] || 0) + 1; });
      return apiJson(res, 200, { ok: true, stats: { total, registered, completed, avgScore, bottlenecks } });
    }

    if (p === '/api/v1/leads' && req.method === 'GET') {
      let items = readData();
      const status = url.searchParams.get('status');
      const phone = url.searchParams.get('phone');
      const limit = parseInt(url.searchParams.get('limit') || '0', 10);
      if (status === 'consult' || status === 'registered') items = items.filter(x => x.consultRequested === true);
      else if (status === 'completed') items = items.filter(x => x.completed !== false);
      else if (status === 'partial') items = items.filter(x => x.completed === false);
      if (phone) {
        const np = normalizePhone(phone);
        items = items.filter(x => x.phone === np);
      }
      if (limit > 0) items = items.slice(0, limit);
      return apiJson(res, 200, { ok: true, count: items.length, items });
    }

    if (p === '/api/v1/leads' && req.method === 'POST') {
      return parseBody(req, body => {
        const name = String(body.name || '').trim().slice(0, 100);
        const phone = normalizePhone(body.phone);
        if (name.length < 2) return apiJson(res, 400, { ok: false, error: 'فیلد name الزامی است.' });
        const data = readData();
        const now = new Date().toISOString();
        const rec = {
          id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
          name, phone,
          bizName: String(body.bizName || '').trim().slice(0, 120),
          bizType: String(body.bizType || '').slice(0, 50),
          channels: Array.isArray(body.channels) ? body.channels.slice(0, 10) : [],
          score: Number(body.score) || 0,
          bottleneck: String(body.bottleneck || '').slice(0, 80),
          stageScores: Array.isArray(body.stageScores) ? body.stageScores.slice(0, 12) : [],
          progressPct: typeof body.progressPct === 'number' ? body.progressPct : 100,
          stageTitle: String(body.stageTitle || 'ثبت از طریق API').slice(0, 80),
          completed: body.completed !== false,
          consultRequested: !!body.consultRequested,
          note: String(body.note || '').slice(0, 500),
          crmStatus: String(body.crmStatus || 'جدید').slice(0, 40),
          adminNote: String(body.adminNote || '').slice(0, 1000),
          read: false,
          events: [{ text: 'ثبت از طریق API خارجی', time: now }],
          date: now,
          lastActive: now
        };
        data.unshift(rec);
        writeData(data);
        return apiJson(res, 201, { ok: true, id: rec.id, item: rec });
      });
    }

    if (p.startsWith('/api/v1/leads/')) {
      const id = decodeURIComponent(p.slice('/api/v1/leads/'.length));
      if (req.method === 'GET') {
        const item = readData().find(x => x.id === id);
        if (!item) return apiJson(res, 404, { ok: false, error: 'یافت نشد.' });
        return apiJson(res, 200, { ok: true, item });
      }
      if (req.method === 'PATCH') {
        return parseBody(req, body => {
          const data = readData();
          const item = data.find(x => x.id === id);
          if (!item) return apiJson(res, 404, { ok: false, error: 'یافت نشد.' });
          if (typeof body.crmStatus === 'string') item.crmStatus = body.crmStatus.trim().slice(0, 40);
          if (typeof body.adminNote === 'string') item.adminNote = body.adminNote.trim().slice(0, 1000);
          if (typeof body.read === 'boolean') item.read = body.read;
          if (typeof body.consultRequested === 'boolean') item.consultRequested = body.consultRequested;
          writeData(data);
          return apiJson(res, 200, { ok: true, item });
        });
      }
    }

    return apiJson(res, 404, { ok: false, error: 'مسیر API یافت نشد.' });
  }

  // ---------- تنظیمات عمومی (لوگو، موزیک، ویس، اینستاگرام، ویدیو) ----------
  if (p === '/api/settings' && req.method === 'GET') {
    return json(res, 200, { ok: true, settings: readSettings() });
  }

  // ---------- ثبت و بروزرسانی لحظه‌ای پیشرفت و فعالیت کاربر (عمومی) ----------
  if (p === '/api/track' && req.method === 'POST') {
    return parseBody(req, body => {
      const data = readData();
      const now = new Date().toISOString();
      const phone = normalizePhone(body.phone);
      let rec = body.id ? data.find(x => x.id === body.id) : null;
      if (!rec && phone) {
        rec = data.find(x => x.phone && normalizePhone(x.phone) === phone);
      }

      if (!rec) {
        const name = String(body.name || '').trim().slice(0, 100);
        const bizName = String(body.bizName || '').trim().slice(0, 120);
        if (name.length < 2) return json(res, 400, { ok: false, error: 'نام نامعتبر است.' });
        rec = {
          id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
          name, phone, bizName,
          bizType: String(body.bizType || '').slice(0, 50),
          channels: Array.isArray(body.channels) ? body.channels.map(c => String(c).slice(0, 40)).slice(0, 10) : [],
          note: '',
          score: Number(body.score) || 0,
          bottleneck: String(body.bottleneck || '').slice(0, 80),
          stageScores: Array.isArray(body.stageScores) ? body.stageScores.slice(0, 12) : [],
          progressPct: Number(body.progressPct) || 0,
          stageTitle: String(body.stageTitle || '').slice(0, 80),
          completed: !!body.completed,
          consultRequested: false,
          read: false,
          events: [],
          date: now,
          lastActive: now
        };
        data.unshift(rec);
      } else {
        if (body.name && String(body.name).trim().length >= 2) rec.name = String(body.name).trim().slice(0, 100);
        if (body.bizName && String(body.bizName).trim().length >= 2) rec.bizName = String(body.bizName).trim().slice(0, 120);
        if (body.bizType && String(body.bizType).trim()) rec.bizType = String(body.bizType).trim().slice(0, 50);
        if (Array.isArray(body.channels)) rec.channels = body.channels.map(c => String(c).slice(0, 40)).slice(0, 10);
        if (Array.isArray(body.stageScores) && body.stageScores.length) rec.stageScores = body.stageScores.slice(0, 12);
        if (typeof body.progressPct === 'number') rec.progressPct = Math.max(rec.progressPct || 0, body.progressPct);
        if (typeof body.stageTitle === 'string' && body.stageTitle) rec.stageTitle = body.stageTitle.slice(0, 80);
        if (body.completed) rec.completed = true;
        if (typeof body.score === 'number' && body.score > 0) rec.score = body.score;
        if (typeof body.bottleneck === 'string' && body.bottleneck) rec.bottleneck = body.bottleneck.slice(0, 80);
        rec.lastActive = now;
      }

      if (typeof body.event === 'string' && body.event.trim()) {
        if (!Array.isArray(rec.events)) rec.events = [];
        const evText = body.event.trim().slice(0, 120);
        const lastEv = rec.events[rec.events.length - 1];
        if (!lastEv || lastEv.text !== evText) {
          rec.events.push({ text: evText, time: now });
          if (rec.events.length > 40) rec.events = rec.events.slice(-40);
        }
      }

      writeData(data);
      json(res, 200, { ok: true, id: rec.id });
    });
  }

  // ---------- ثبت خودکار آمار عارضه‌یابی (عمومی) ----------
  if (p === '/api/diagnosis' && req.method === 'POST') {
    return parseBody(req, body => {
      const name = String(body.name || '').trim().slice(0, 100);
      const phone = normalizePhone(body.phone);
      const bizName = String(body.bizName || '').trim().slice(0, 120);
      const channels = Array.isArray(body.channels) ? body.channels.map(c => String(c).slice(0, 40)).slice(0, 10) : [];
      if (name.length < 2) return json(res, 400, { ok: false, error: 'نام نامعتبر است.' });
      const data = readData();
      const now = new Date().toISOString();
      let existing = body.id ? data.find(x => x.id === body.id) : null;
      if (!existing && phone) existing = data.find(x => x.phone && normalizePhone(x.phone) === phone);
      if (existing) {
        existing.channels = channels;
        existing.score = Number(body.score) || 0;
        existing.bottleneck = String(body.bottleneck || '').slice(0, 80);
        existing.completed = true;
        existing.progressPct = 100;
        existing.stageTitle = 'تکمیل عارضه‌یابی';
        existing.lastActive = now;
        if (!Array.isArray(existing.events)) existing.events = [];
        existing.events.push({ text: 'تکمیل عارضه‌یابی و مشاهده گزارش', time: now });
        writeData(data);
        return json(res, 200, { ok: true, id: existing.id });
      }
      const id = crypto.randomUUID ? crypto.randomUUID() : String(Date.now());
      data.unshift({
        id,
        name, phone, bizName, note: '', channels,
        bizType: String(body.bizType || '').slice(0, 50),
        score: Number(body.score) || 0,
        bottleneck: String(body.bottleneck || '').slice(0, 80),
        progressPct: 100,
        stageTitle: 'تکمیل عارضه‌یابی',
        completed: true,
        consultRequested: false,
        read: false,
        events: [{ text: 'تکمیل عارضه‌یابی و مشاهده گزارش', time: now }],
        date: now,
        lastActive: now
      });
      writeData(data);
      json(res, 200, { ok: true, id });
    });
  }

  // ---------- ثبت نام در همایش تفکر در حرکت (عمومی) ----------
  if (p === '/api/consultation' && req.method === 'POST') {
    return parseBody(req, body => {
      const name = String(body.name || '').trim().slice(0, 100);
      const phone = normalizePhone(body.phone);
      const bizName = String(body.bizName || '').trim().slice(0, 120);
      const note = String(body.note || '').trim().slice(0, 500);
      const callTime = String(body.callTime || '').trim().slice(0, 60);
      const channels = Array.isArray(body.channels) ? body.channels.map(c => String(c).slice(0, 40)).slice(0, 10) : [];
      if (name.length < 3) return json(res, 400, { ok: false, error: 'نام و نام خانوادگی را کامل وارد کنید.' });
      if (!/^09\d{9}$/.test(phone) && !/^0\d{9,10}$/.test(phone)) return json(res, 400, { ok: false, error: 'شماره تماس معتبر وارد کنید (مثلاً 09123456789).' });
      const data = readData();
      const now = new Date().toISOString();
      let existing = body.id ? data.find(x => x.id === body.id) : null;
      if (!existing && phone) existing = data.find(x => x.phone && normalizePhone(x.phone) === phone);
      if (existing) {
        existing.consultRequested = true;
        existing.completed = true;
        existing.progressPct = 100;
        existing.note = note;
        if (callTime) existing.callTime = callTime;
        existing.read = false;
        existing.lastActive = now;
        if (!Array.isArray(existing.events)) existing.events = [];
        existing.events.push({ text: 'ثبت‌نام در همایش تفکر در حرکت', time: now });
      } else {
        data.unshift({
          id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
          name, phone, bizName, note, callTime, channels,
          bizType: String(body.bizType || '').slice(0, 50),
          score: Number(body.score) || 0,
          bottleneck: String(body.bottleneck || '').slice(0, 80),
          progressPct: 100,
          stageTitle: 'ثبت‌نام در همایش تفکر در حرکت',
          completed: true,
          consultRequested: true,
          read: false,
          events: [{ text: 'ثبت‌نام در همایش تفکر در حرکت', time: now }],
          date: now,
          lastActive: now
        });
      }
      writeData(data);
      json(res, 200, { ok: true });
    });
  }

  // ---------- دانلود گزارش اختصاصی کاربر (عمومی با شناسه) ----------
  if (p.startsWith('/api/report/') && req.method === 'GET') {
    const id = decodeURIComponent(p.slice('/api/report/'.length));
    const rec = readData().find(x => x.id === id);
    if (!rec) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('گزارش یافت نشد'); }
    const html = buildReportHtml(rec, readSettings());
    const fname = encodeURIComponent(`گزارش-${rec.bizName || rec.name}.html`);
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Disposition': `attachment; filename="sales-report.html"; filename*=UTF-8''${fname}`
    });
    return res.end(html);
  }

  // ---------- ورود / خروج مدیر ----------
  if (p === '/api/admin/login' && req.method === 'POST') {
    return parseBody(req, body => {
      if (String(body.password || '') === getAdminPassword()) {
        const token = crypto.randomBytes(24).toString('hex');
        sessions.add(token);
        const isHttps = req.headers['x-forwarded-proto'] === 'https';
        const cookieFlags = isHttps ? 'SameSite=None; Secure' : 'SameSite=Lax';
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Set-Cookie': `admin_token=${token}; HttpOnly; Path=/; Max-Age=43200; ${cookieFlags}`
        });
        return res.end(JSON.stringify({ ok: true, token }));
      }
      json(res, 401, { ok: false, error: 'رمز عبور اشتباه است.' });
    });
  }
  if (p === '/api/admin/logout' && req.method === 'POST') {
    const t = getAuthToken(req, url); if (t) sessions.delete(t);
    res.writeHead(200, { 'Content-Type': 'application/json', 'Set-Cookie': 'admin_token=; HttpOnly; Path=/; Max-Age=0; SameSite=None; Secure' });
    return res.end(JSON.stringify({ ok: true }));
  }

  // ---------- API پنل مدیریت (نیازمند ورود) ----------
  if (p.startsWith('/api/admin/')) {
    if (!isAuthed(req, url)) return json(res, 401, { ok: false, error: 'ابتدا وارد شوید.' });

    if (p === '/api/admin/list' && req.method === 'GET') return json(res, 200, { ok: true, items: readData() });

    if (p === '/api/admin/read' && req.method === 'POST') return parseBody(req, body => {
      const d = readData(); const it = d.find(x => x.id === body.id); if (it) it.read = true; writeData(d); json(res, 200, { ok: true });
    });

    if (p === '/api/admin/crm' && req.method === 'POST') return parseBody(req, body => {
      const d = readData();
      const it = d.find(x => x.id === body.id);
      if (!it) return json(res, 404, { ok: false, error: 'مورد یافت نشد.' });
      if (typeof body.crmStatus === 'string') it.crmStatus = body.crmStatus.trim().slice(0, 40);
      if (typeof body.adminNote === 'string') it.adminNote = body.adminNote.trim().slice(0, 1000);
      it.read = true;
      writeData(d);
      json(res, 200, { ok: true });
    });

    if (p === '/api/admin/apikey' && req.method === 'GET') {
      return json(res, 200, { ok: true, apiKey: getApiKey() });
    }
    if (p === '/api/admin/apikey/regenerate' && req.method === 'POST') {
      const s = readSettings();
      s.apiKey = 'sh_' + crypto.randomBytes(20).toString('hex');
      writeSettings(s);
      return json(res, 200, { ok: true, apiKey: s.apiKey });
    }

    if (p === '/api/admin/password' && req.method === 'POST') return parseBody(req, body => {
      const curPwd = String(body.currentPassword || '');
      const newPwd = String(body.newPassword || '').trim();
      if (curPwd !== getAdminPassword()) return json(res, 400, { ok: false, error: 'رمز عبور فعلی اشتباه است.' });
      if (newPwd.length < 4) return json(res, 400, { ok: false, error: 'رمز عبور جدید باید حداقل ۴ کاراکتر باشد.' });
      const s = readSettings();
      s.adminPassword = newPwd;
      writeSettings(s);
      json(res, 200, { ok: true });
    });

    if (p === '/api/admin/delete' && req.method === 'POST') return parseBody(req, body => {
      writeData(readData().filter(x => x.id !== body.id)); json(res, 200, { ok: true });
    });

    if (p === '/api/admin/clear' && req.method === 'POST') { writeData([]); return json(res, 200, { ok: true }); }

    if (p === '/api/admin/settings' && req.method === 'POST') {
      return parseBody(req, body => {
        const cur = readSettings();
        const next = { ...cur };
        if (typeof body.voiceTitle === 'string') next.voiceTitle = body.voiceTitle.trim().slice(0, 120);
        if (typeof body.voiceDesc === 'string') next.voiceDesc = body.voiceDesc.trim().slice(0, 500);
        if (typeof body.instagramUrl === 'string') next.instagramUrl = body.instagramUrl.trim().slice(0, 300);
        if (typeof body.videoTitle === 'string') next.videoTitle = body.videoTitle.trim().slice(0, 150);
        if (typeof body.seminarPhone === 'string') next.seminarPhone = body.seminarPhone.trim().slice(0, 40);
        if (typeof body.showUrgency === 'boolean') next.showUrgency = body.showUrgency;
        if (typeof body.urgencyText === 'string') next.urgencyText = body.urgencyText.trim().slice(0, 220);
        if (body.clearMusic) next.musicUrl = '';
        if (body.clearVoice) next.voiceUrl = '';
        if (body.clearVideo) next.videoUrl = '';
        if (body.clearPoster) next.videoPosterUrl = '';
        if (body.resetLogo) next.logoUrl = '/logo.png';
        const saved = writeSettings(next);
        const { adminPassword, ...pub } = saved;
        json(res, 200, { ok: true, settings: pub });
      });
    }

    // آپلود فایل‌های رسانه‌ای (لوگو، موزیک، ویس، ویدیو) به صورت استریم
    if (p === '/api/admin/upload' && req.method === 'POST') {
      req.setTimeout(0);
      res.setTimeout(0);
      const type = url.searchParams.get('type');
      const rawExt = (url.searchParams.get('ext') || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const allowedTypes = {
        logo: ['png', 'jpg', 'jpeg', 'webp', 'svg', 'gif', 'jfif'],
        poster: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'jfif'],
        music: ['mp3', 'wav', 'ogg', 'm4a', 'webm', 'aac', 'flac', 'opus'],
        voice: ['mp3', 'wav', 'ogg', 'm4a', 'webm', 'aac', 'flac', 'opus'],
        video: ['mp4', 'webm', 'mov', 'm4v', 'mkv']
      };
      if (!allowedTypes[type] || !allowedTypes[type].includes(rawExt)) {
        return json(res, 400, { ok: false, error: `فرمت فایل (.${rawExt || 'نامشخص'}) مجاز نیست.` });
      }
      const filename = `${type}-${Date.now()}.${rawExt}`;
      const dest = path.join(UPLOADS_DIR, filename);
      const maxBytes = type === 'video' ? 500 * 1024 * 1024 : 60 * 1024 * 1024;
      let received = 0;
      let aborted = false;
      const ws = fs.createWriteStream(dest);

      req.on('data', chunk => {
        received += chunk.length;
        if (received > maxBytes) {
          aborted = true;
          ws.destroy();
          fs.unlink(dest, () => {});
          json(res, 413, { ok: false, error: 'حجم فایل بیش از حد مجاز است.' });
          req.destroy();
        }
      });
      req.on('error', () => {
        if (!aborted) {
          aborted = true;
          ws.destroy();
          fs.unlink(dest, () => {});
        }
      });
      req.pipe(ws);
      ws.on('finish', () => {
        if (aborted) return;
        const cur = readSettings();
        const keyMap = { logo: 'logoUrl', poster: 'videoPosterUrl', music: 'musicUrl', voice: 'voiceUrl', video: 'videoUrl' };
        const oldUrl = cur[keyMap[type]];
        if (oldUrl && oldUrl.startsWith('/uploads/')) {
          const oldPath = path.join(ROOT, oldUrl);
          if (oldPath.startsWith(UPLOADS_DIR) && fs.existsSync(oldPath)) {
            fs.unlink(oldPath, () => {});
          }
        }
        cur[keyMap[type]] = '/uploads/' + filename;
        const saved = writeSettings(cur);
        const { adminPassword, ...pub } = saved;
        json(res, 200, { ok: true, url: cur[keyMap[type]], settings: pub });
      });
      ws.on('error', () => {
        if (!aborted) json(res, 500, { ok: false, error: 'خطا در ذخیره فایل روی سرور.' });
      });
      return;
    }

    if (p.startsWith('/api/admin/report/') && req.method === 'GET') {
      const id = decodeURIComponent(p.slice('/api/admin/report/'.length));
      const rec = readData().find(x => x.id === id);
      if (!rec) return json(res, 404, { ok: false, error: 'گزارش یافت نشد.' });
      const html = buildReportHtml(rec, readSettings());
      const fname = encodeURIComponent(`گزارش-${rec.bizName || rec.name}.html`);
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Disposition': `attachment; filename="sales-report.html"; filename*=UTF-8''${fname}`
      });
      return res.end(html);
    }

    if (p === '/api/admin/export' && req.method === 'GET') {
      const d = readData();
      const esc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const rows = [['ردیف', 'نام و نام خانوادگی', 'شماره تماس', 'بازه زمانی تماس', 'نام کسب‌وکار', 'نوع کسب‌وکار', 'کانال‌های ارتباطی', 'امتیاز سلامت فروش', 'گلوگاه اصلی', 'نوع ثبت', 'وضعیت پیگیری CRM', 'یادداشت ادمین', 'توضیحات کاربر', 'وضعیت', 'تاریخ ثبت']];
      d.forEach((x, i) => rows.push([
        i + 1, x.name, x.phone, x.callTime || '', x.bizName || '', x.bizType,
        Array.isArray(x.channels) ? x.channels.join('، ') : '',
        x.score, x.bottleneck,
        x.consultRequested === true ? 'درخواست مشاوره' : (x.completed === false ? 'ناتمام' : 'فقط عارضه‌یابی'),
        x.crmStatus || 'جدید', x.adminNote || '',
        x.note, x.read ? 'خوانده‌شده' : 'جدید',
        new Date(x.date).toLocaleString('fa-IR')
      ]));
      const csv = '\uFEFF' + rows.map(r => r.map(esc).join(',')).join('\n');
      res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="consultations.csv"' });
      return res.end(csv);
    }
    return json(res, 404, { ok: false });
  }

  // ---------- فایل‌های استاتیک ----------
  if (p === '/' || p === '/index.html') return serveFile(req, res, path.join(ROOT, 'index.html'));
  if (p === '/admin') return serveFile(req, res, path.join(ROOT, 'admin.html'));
  const filePath = path.join(ROOT, decodeURIComponent(p));
  if (filePath.startsWith(ROOT) && fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    const base = path.basename(filePath);
    if (base === 'data.json' || base === 'settings.json' || base === 'server.js') {
      res.writeHead(403); return res.end('دسترسی ندارید');
    }
    return serveFile(req, res, filePath);
  }
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('صفحه یافت نشد');
});

server.requestTimeout = 0;
server.listen(PORT, '0.0.0.0', () => console.log(ADMIN_ONLY
  ? `✅ سرور پنل مدیریت فعال است — http://localhost:${PORT}/admin`
  : `✅ سرور آکادمی کسب و کار شهمیر حبیبی فعال است — http://localhost:${PORT}  |  پنل مدیریت: http://localhost:${PORT}/admin`));
