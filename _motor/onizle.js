#!/usr/bin/env node
// Yerel önizleme.
//   node _motor/onizle.js --tum                → 8 sitenin hepsi (liste sayfası tarayıcıda açılır)
//   node _motor/onizle.js yenimahalleajans.com → tek site
// Boş port otomatik bulunur (4800'den başlar); 8080 gibi başka programların
// kullandığı portlarla çakışmaz.
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
const { exec } = require('child_process');
const { build, siteListesi } = require('./build');
const KOK = path.resolve(__dirname, '..');
const TIP = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.xml': 'application/xml; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };

function dinle(server, port) {
  return new Promise((ok, hata) => {
    const basarili = () => { server.off('error', basarisiz); ok(port); };
    const basarisiz = (e) => { server.off('listening', basarili); (e.code === 'EADDRINUSE' || e.code === 'EACCES') && port < 4999 ? ok(dinle(server, port + 1)) : hata(e); };
    server.once('listening', basarili);
    server.once('error', basarisiz);
    server.listen(port, '127.0.0.1');
  });
}

function siteSunucusu(site) {
  const DIST = path.join(KOK, site, 'dist');
  return http.createServer((req, res) => {
    let istek;
    try { istek = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { istek = '/'; }
    let p = path.normalize(path.join(DIST, istek));
    if (!p.startsWith(DIST)) { res.writeHead(403); return res.end(); }
    try { if (fs.statSync(p).isDirectory()) p = path.join(p, 'index.html'); } catch {}
    if (!fs.existsSync(p)) {
      const sayfa404 = path.join(DIST, '404.html');
      res.writeHead(404, { 'content-type': TIP['.html'] });
      return res.end(fs.existsSync(sayfa404) ? fs.readFileSync(sayfa404) : `<h1>404</h1><p>${istek} bulunamadı. Klasör: ${DIST}</p>`);
    }
    res.writeHead(200, { 'content-type': TIP[path.extname(p).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
    fs.createReadStream(p).pipe(res);
  });
}

function tarayicidaAc(url) {
  const komut = process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`;
  exec(komut, () => {});
}

(async () => {
  const arg = process.argv[2] || '--tum';
  const siteler = arg === '--tum' ? siteListesi() : [arg];
  if (!siteler.length) { console.error('HATA: site klasörü bulunamadı. Klasör: ' + KOK); process.exit(1); }

  const liste = [];
  const listeSunucu = http.createServer((req, res) => {
    res.writeHead(200, { 'content-type': TIP['.html'] });
    res.end(`<!doctype html><html lang="tr"><meta charset="utf-8"><title>Haber siteleri önizleme</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:760px;margin:40px auto;padding:0 16px}a{display:flex;gap:14px;align-items:center;padding:14px;border:1px solid #ddd;border-radius:10px;margin:10px 0;color:#111;text-decoration:none}a:hover{border-color:#888}i{width:18px;height:46px;border-radius:4px;flex:none}small{display:block;color:#666}</style>
<h1>Haber siteleri önizleme</h1>${liste.map((x) => `<a href="http://127.0.0.1:${x.port}/" target="_blank"><i style="background:${x.renk}"></i><span><b>${x.ad}</b> · ${x.s}<small>${x.karakter}</small></span></a>`).join('')}`);
  });
  const listePort = await dinle(listeSunucu, 4800);
  let port = listePort;
  for (const s of siteler) {
    if (!fs.existsSync(path.join(KOK, s, 'dist', 'index.html'))) { console.log(`${s} derleniyor...`); build(s); }
    const S = JSON.parse(fs.readFileSync(path.join(KOK, s, 'site.json'), 'utf8'));
    port = await dinle(siteSunucusu(s), port + 1);
    liste.push({ s, port, ad: S.name, renk: S.renk, karakter: S.karakter || '' });
  }

  const listeUrl = siteler.length > 1 ? `http://127.0.0.1:${listePort}/` : `http://127.0.0.1:${liste[0].port}/`;

  console.log('');
  liste.forEach((x) => console.log(`  ${x.ad.padEnd(22)} http://127.0.0.1:${x.port}/`));
  console.log(`\n  Tüm siteler listesi:   ${listeUrl}\n`);
  console.log('  Kapatmak için bu pencereyi kapatın veya Ctrl+C basın.\n');
  tarayicidaAc(listeUrl);
})().catch((e) => { console.error('\nHATA: ' + (e && e.stack || e)); process.exit(1); });
