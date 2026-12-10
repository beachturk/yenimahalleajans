'use strict';
// Görseli olmayan haberler için otomatik, telifsiz SVG kapak görseli üretir.
const { esc } = require('./lib');
const PALET = ['#1f2937', '#0f3d5e', '#14532d', '#4c1d95', '#7c2d12', '#134e4a', '#3f3f46', '#1e3a8a', '#701a75', '#365314'];
function renkSec(s) { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return PALET[h % PALET.length]; }
function satirla(metin, max) {
  const kel = metin.split(/\s+/), sat = [];
  let s = '';
  for (const k of kel) { if ((s + ' ' + k).trim().length > max && s) { sat.push(s); s = k; } else s = (s + ' ' + k).trim(); }
  if (s) sat.push(s);
  return sat;
}
function kapakSVG({ baslik, kategori, katSlug, site, ana, tarih }) {
  const zemin = renkSec(katSlug || kategori || 'x');
  let boy = 64, sat = satirla(baslik, 30);
  if (sat.length > 4) { boy = 52; sat = satirla(baslik, 38); }
  if (sat.length > 5) sat = [...sat.slice(0, 4), sat.slice(4).join(' ').slice(0, 34) + '…'];
  const ara = Math.round(boy * 1.22), y0 = 330 - ((sat.length - 1) * ara) / 2;
  const metin = sat.map((s, i) => `<text x="80" y="${Math.round(y0 + i * ara)}" font-size="${boy}" font-weight="800" fill="#fff">${esc(s)}</text>`).join('');
  const kg = Math.max(140, kategori.length * 17 + 48);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 675" width="1200" height="675" font-family="Segoe UI,Roboto,Arial,sans-serif">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${zemin}"/><stop offset="1" stop-color="#0b0f17"/></linearGradient></defs>
<rect width="1200" height="675" fill="url(#g)"/><rect width="1200" height="14" fill="${ana}"/>
<circle cx="1080" cy="560" r="260" fill="#fff" opacity=".04"/><circle cx="1120" cy="120" r="140" fill="#fff" opacity=".04"/>
<rect x="80" y="70" width="${kg}" height="50" rx="6" fill="${ana}"/><text x="${80 + kg / 2}" y="104" font-size="26" font-weight="700" fill="#fff" text-anchor="middle">${esc(kategori.toLocaleUpperCase('tr-TR'))}</text>
${metin}
<rect x="80" y="575" width="56" height="56" rx="8" fill="${ana}"/><text x="108" y="613" font-size="26" font-weight="800" fill="#fff" text-anchor="middle">YA</text>
<text x="152" y="603" font-size="28" font-weight="700" fill="#fff">${esc(site)}</text><text x="152" y="630" font-size="20" fill="#cbd5e1">${esc(tarih)}</text>
</svg>`;
}
module.exports = { kapakSVG };
