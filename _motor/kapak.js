'use strict';
// Görseli olmayan haberler için otomatik, telifsiz SVG kapak görseli üretir.
// Kartlarda başlık zaten üstte yazdığı için kapakta başlık tekrarlanmaz: kategori rengi, büyük kategori adı
// ve habere özgü (slug'dan türetilen) desen kullanılır; böylece her kapak farklı görünür.
const { esc } = require('./lib');
const KAT_RENK = {
  gundem: ['#b91c1c', '#450a0a'], 'yerel-yonetim': ['#1d4ed8', '#0b1a4a'], ekonomi: ['#047857', '#022c22'],
  egitim: ['#7c3aed', '#2e1065'], saglik: ['#0e7490', '#082f49'], spor: ['#ea580c', '#431407'],
  'kultur-sanat': ['#be185d', '#3b0a24'], yasam: ['#4d7c0f', '#1a2e05'],
};
const YEDEK = [['#334155', '#0f172a'], ['#9a3412', '#2a0e05'], ['#0f766e', '#042f2e'], ['#6d28d9', '#1e1040']];
function hash(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return h; }
function rastgele(tohum) { let x = tohum || 1; return () => { x ^= x << 13; x >>>= 0; x ^= x >> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; }; }
function kapakSVG({ baslik, kategori, katSlug, site, ana, tarih, slug }) {
  const [r1, r2] = KAT_RENK[katSlug] || YEDEK[hash(katSlug || kategori) % YEDEK.length];
  const R = rastgele(hash(slug || baslik));
  const desen = R() < 0.5
    ? Array.from({ length: 5 }, () => `<circle cx="${Math.round(R() * 1200)}" cy="${Math.round(R() * 675)}" r="${Math.round(60 + R() * 260)}" fill="#fff" opacity="${(0.03 + R() * 0.06).toFixed(2)}"/>`).join('')
    : Array.from({ length: 7 }, (_, i) => { const x = Math.round(R() * 1400) - 200; return `<rect x="${x}" y="-200" width="${Math.round(30 + R() * 120)}" height="1200" fill="#fff" opacity="${(0.03 + R() * 0.05).toFixed(2)}" transform="rotate(${Math.round(20 + R() * 30)} ${x} 0)"/>`; }).join('');
  const kat = kategori.toLocaleUpperCase('tr-TR');
  const boy = kat.length > 10 ? 96 : 128;
  const aci = Math.round(R() * 360);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 675" width="1200" height="675" font-family="Segoe UI,Roboto,Arial,sans-serif" role="img" aria-label="${esc(baslik)}">
<defs><linearGradient id="g" gradientTransform="rotate(${aci} .5 .5)"><stop offset="0" stop-color="${r1}"/><stop offset="1" stop-color="${r2}"/></linearGradient></defs>
<rect width="1200" height="675" fill="url(#g)"/>${desen}
<text x="600" y="${300 + boy / 3}" font-size="${boy}" font-weight="900" fill="#fff" fill-opacity=".92" text-anchor="middle" letter-spacing="4">${esc(kat)}</text>
<rect x="540" y="${340 + boy / 3}" width="120" height="8" rx="4" fill="${ana}"/>
<text x="600" y="${400 + boy / 3}" font-size="26" fill="#fff" fill-opacity=".75" text-anchor="middle">${esc(site)} · ${esc(tarih)}</text>
</svg>`;
}
module.exports = { kapakSVG };
