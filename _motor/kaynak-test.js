#!/usr/bin/env node
// Bir sitenin haber kaynaklarını dener ve hangisinin çalıştığını raporlar. Hiçbir dosyayı değiştirmez.
// Kullanım: node _motor/kaynak-test.js yenimahalleajans.com
'use strict';
const fs = require('fs');
const path = require('path');
const K = require('./kaynaklar');

const site = process.argv[2] || 'yenimahalleajans.com';
const S = JSON.parse(fs.readFileSync(path.join(__dirname, '..', site, 'site.json'), 'utf8'));
const kelimeler = [S.ilce, ...(S.anahtarKelimeler || [])];

(async () => {
  console.log(`\n=== ${S.name}: kaynak testi ===\n`);
  let calisan = 0;
  for (const k of S.kaynaklar || []) {
    try {
      const { ogeler, yontem } = await K.kaynaktanOgeler(k);
      const ilgili = ogeler.filter((o) => K.icerirMi(`${o.baslik} ${o.ozet}`, kelimeler));
      calisan++;
      console.log(`✔ ${k.ad}\n   yöntem: ${yontem}\n   ${ogeler.length} bağlantı, başlığında ilçe geçen: ${ilgili.length}`);
      ogeler.slice(0, 3).forEach((o) => console.log(`   - ${o.baslik.slice(0, 90)}`));
    } catch (e) {
      console.log(`✖ ${k.ad}\n   ${e.message.slice(0, 300)}`);
    }
    console.log('');
  }
  try {
    const h = await K.havaDurumu(S);
    console.log(h ? `✔ Hava durumu: bugün ${h[0].durum}, ${h[0].enDusuk}/${h[0].enYuksek} °C` : '– Hava durumu ayarlı değil');
  } catch (e) { console.log(`✖ Hava durumu: ${e.message}`); }
  try {
    const e = await K.nobetciEczaneler(S);
    console.log(e ? `${e.liste.length ? '✔' : '⚠'} Nöbetçi eczane (${e.url}): ${e.liste.length} kayıt` : '– Nöbetçi eczane ayarlı değil');
    if (e) e.liste.slice(0, 3).forEach((x) => console.log(`   - ${x.slice(0, 120)}`));
  } catch (e) { console.log(`✖ Nöbetçi eczane: ${e.message}`); }
  console.log(`\nÇalışan haber kaynağı: ${calisan} / ${(S.kaynaklar || []).length}\n`);
})();
