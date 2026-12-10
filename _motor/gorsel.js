// Haber görselleri: her yazıya gerçek bir fotoğraf bulur.
// Sıra: 1) kaynak kurumun kendi fotoğrafı (og:image) + kaynak adı
//       2) Openverse'te (anahtarsız, ücretsiz) ticari kullanıma açık CC fotoğraf, konuya göre aranır + fotoğrafçı/lisans
//       3) _motor/gorsel-havuz.json içindeki kategori fotoğrafları (aynı lisans bilgileriyle)
//       4) Hiçbiri olmazsa build otomatik SVG kapak üretir.
// Aynı fotoğraf iki kez kullanılmaz: icerik/.gorsel-kullanilan.json tutulur.
const fs = require('fs');
const path = require('path');
const K = require('./kaynaklar');
const L = require('./lib');

const UA = 'Mozilla/5.0 (compatible; YerelHaberBot/1.0)';
const HAVUZ = (() => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'gorsel-havuz.json'), 'utf8')); } catch { return {}; } })();

// Servis yazıları ve kategoriler için İngilizce arama ifadeleri (Openverse İngilizce etiketlerle daha iyi sonuç verir)
const SORGU = {
  'hava-durumu': ['Ankara skyline', 'Ankara city view', 'Ankara winter', 'city clouds sky'],
  'yol-durumu': ['road works asphalt', 'road construction', 'traffic road Ankara', 'tram metro station'],
  'nobetci-eczaneler': ['pharmacy', 'pharmacy shop', 'pharmacist medicine'],
  gundem: ['Ankara city', 'Ankara street'],
  'yerel-yonetim': ['city hall', 'municipality Turkey', 'Ankara city'],
  ekonomi: ['market stall Turkey', 'shopping street', 'bazaar'],
  egitim: ['school classroom', 'students classroom', 'library students'],
  saglik: ['hospital', 'health clinic', 'doctor'],
  spor: ['football match', 'sports field', 'stadium'],
  'kultur-sanat': ['art exhibition', 'museum gallery', 'concert stage'],
  yasam: ['park Ankara', 'city park', 'Turkish tea'],
};
// Türkçe başlık/etiket → İngilizce arama ifadesi
const SOZLUK = [
  [/futbol/, 'football'], [/basketbol/, 'basketball'], [/voleybol/, 'volleyball'], [/yuzme|havuz/, 'swimming pool'], [/kosu|maraton/, 'running race'],
  [/sergi|sergievi/, 'art exhibition'], [/muze/, 'museum'], [/konser/, 'concert'], [/tiyatro/, 'theatre stage'], [/kutuphane/, 'library'],
  [/eczacilik|eczane|ilac/, 'pharmacy'], [/hastane/, 'hospital'], [/saglikli hayat|saglik merkezi|aile hekimi/, 'health clinic'], [/asi/, 'vaccination'],
  [/fen lisesi|lise|okul|ogrenci|ogretmen/, 'school students'], [/universite/, 'university campus'], [/dijital|internet|siber/, 'computer laptop'], [/hukuk/, 'law books'],
  [/engelli/, 'wheelchair accessibility'], [/yasli|huzurevi/, 'elderly people'], [/cocuk/, 'children playground'], [/kadin/, 'women'],
  [/tuketici|alisveris|market/, 'shopping market'], [/pazar/, 'street market'], [/esnaf/, 'small shop'], [/istihdam|is ilani|kariyer/, 'job interview'],
  [/kent konseyi|meclis|toplanti/, 'meeting room'], [/belediye/, 'city hall'], [/park|yesil alan|agac/, 'city park'], [/cop|atik|geri donusum/, 'recycling'],
  [/kar|kis|buzlanma/, 'snow street'], [/yagmur|sel/, 'rain street'], [/asfalt|yol/, 'road works asphalt'], [/metro|ankaray/, 'metro train'], [/otobus|ego/, 'city bus'],
  [/su kesinti|aski/, 'water pipe'], [/elektrik/, 'power lines'], [/dogalgaz|dogal gaz/, 'gas pipeline'], [/itfaiye|yangin/, 'firefighters'], [/hayvan|kedi|kopek/, 'stray cats'],
];
const sade = (t) => String(t || '').toLocaleLowerCase('tr-TR').replace(/ı/g, 'i').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ç/g, 'c');

function sorgular({ gorselAra, anahtar, baslik, etiketler, kategori }) {
  const q = [];
  if (gorselAra) q.push(gorselAra);
  if (anahtar && SORGU[anahtar]) q.push(...SORGU[anahtar]);
  const metin = sade(`${baslik} ${(etiketler || []).join(' ')}`);
  for (const [re, en] of SOZLUK) if (new RegExp(`(?:^|[^a-z])(?:${re.source})`).test(metin)) q.push(en); // kelime başında eşleşme
  if (kategori && SORGU[kategori]) q.push(...SORGU[kategori]);
  return [...new Set(q)].slice(0, 6);
}

const kayitYolu = (dir) => path.join(dir, 'icerik', '.gorsel-kullanilan.json');
const kayitOku = (dir) => { try { return JSON.parse(fs.readFileSync(kayitYolu(dir), 'utf8')); } catch { return []; } };
const kayitYaz = (dir, liste) => fs.writeFileSync(kayitYolu(dir), JSON.stringify(liste.slice(-2000), null, 1));

const lisansAdi = (l, v) => (l === 'cc0' ? 'CC0' : l === 'pdm' ? 'Kamu malı' : `CC ${String(l).toUpperCase()} ${v || ''}`.trim());
// Haberi yanlış temsil edebilecek fotoğraflar (afet, savaş, mülteci, siyasetçi, kaza vb.) elenir
const HASSAS = /refugee|war|damage|typhoon|earthquake|flood|disaster|protest|riot|police|army|military|soldier|accident|crash|death|dead|funeral|blood|erdo[gğ]an|minister|president|politic|election|campaign|mosque|church|nude|bikini|cvs|walmart|trump|biden/i;
const uygun = (r) => r && r.url && !HASSAS.test(`${r.title || ''} ${(r.tags || []).map((t) => t.name).join(' ')}`) && !/nd/.test(r.license || '') && (!r.width || (r.width >= 800 && r.width >= r.height * 1.15))
  && /flickr|wikimedia/.test(r.provider || r.source || '') && !/logo|icon|map|diagram|poster|screenshot/i.test(r.title || '');

async function openverse(q) {
  const u = `https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&license_type=commercial&page_size=20&mature=false`;
  let r;
  for (let i = 0; i < 3; i++) {
    r = await fetch(u, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(25000) }).catch((e) => ({ ok: false, status: e.message }));
    if (r.ok) break;
    await new Promise((s) => setTimeout(s, 3000 * (i + 1)));
  }
  if (!r.ok) throw new Error(`Openverse HTTP ${r.status}`);
  // Alaka: aranan kelimelerin hepsi başlıkta ya da etiketlerde geçmeli (rastgele araba/manzara fotoğraflarını eler)
  const kelimeler = q.toLowerCase().split(/\s+/).filter((k) => k.length >= 3).map((k) => k.replace(/s$/, ''));
  const alakali = (x) => { const m = `${x.title || ''} ${(x.tags || []).map((t) => t.name).join(' ')}`.toLowerCase(); return kelimeler.every((k) => m.includes(k)); };
  const yerel = (x) => /ankara|turkey|türkiye|turkiye|istanbul|izmir/i.test(`${x.title || ''} ${(x.tags || []).map((t) => t.name).join(' ')}`);
  const liste = ((await r.json()).results || []).filter((x) => uygun(x) && alakali(x));
  return [...liste.filter(yerel), ...liste.filter((x) => !yerel(x))]; // Türkiye'den fotoğraflar önce
}

// Logo, amblem, afiş ve banner'ı dosya adından ve boyut/orandan eler.
const LOGO = /logo|amblem|emblem|arma|favicon|icon|ikon|banner|afis|placeholder|varsayilan|default|share|paylas|kurumsal|bayrak|watermark|sprite/i;
function boyut(buf) {
  if (buf[0] === 0x89 && buf[1] === 0x50) return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20), png: true };
  if (buf.slice(8, 12).toString() === 'WEBP') {
    const t = buf.slice(12, 16).toString();
    if (t === 'VP8X') return { w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3) };
    if (t === 'VP8 ') return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
    if (t === 'VP8L') { const b = buf.readUInt32LE(21); return { w: (b & 0x3fff) + 1, h: ((b >> 14) & 0x3fff) + 1 }; }
  }
  let i = 2;
  while (i < buf.length - 9) {
    if (buf[i] !== 0xff) { i++; continue; }
    const m = buf[i + 1];
    if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { w: buf.readUInt16BE(i + 7), h: buf.readUInt16BE(i + 5) };
    i += 2 + buf.readUInt16BE(i + 2);
  }
  return null;
}
// Wikimedia'da tam boy yerine 1280 px küçük kopya (hızlı sayfa, 5 MB sınırı)
const kucult = (u) => { const m = String(u).match(/^(https:\/\/upload\.wikimedia\.org\/wikipedia\/commons)\/([0-9a-f])\/([0-9a-f]{2})\/([^/]+\.(?:jpe?g|png))$/i); return m ? `${m[1]}/thumb/${m[2]}/${m[3]}/${m[4]}/1280px-${m[4]}` : u; };
async function indir(dir, slug, url) {
  url = kucult(url);
  if (LOGO.test(decodeURIComponent(url).split('?')[0])) throw new Error('logo/afiş olabilir');
  const klasor = path.join(dir, 'statik', 'img', 'haber');
  fs.mkdirSync(klasor, { recursive: true });
  const yol = await K.gorselIndir(url, path.join(klasor, slug.slice(0, 80)));
  const b = boyut(fs.readFileSync(yol));
  // Haber fotoğrafı: en az 700 px genişlik, yatay (1.2-2.4 oran). Logolar genelde küçük/kare, afişler dikey, bannerlar çok geniş.
  if (!b || b.w < 700 || b.w / b.h < 1.2 || b.w / b.h > 2.4 || (b.png && b.w < 1000)) { fs.unlinkSync(yol); throw new Error(`fotoğraf değil (${b ? `${b.w}x${b.h}` : '?'})`); }
  return `/img/haber/${path.basename(yol)}`;
}

const lisansli = (g, r) => ({
  gorsel: g, gorselTemsili: 'evet',
  gorselKaynak: `${r.creator || 'Bilinmeyen'} / ${/wikimedia/.test(r.provider || r.source) ? 'Wikimedia Commons' : 'Flickr'} (temsili)`,
  gorselKaynakUrl: r.foreign_landing_url, gorselYazar: r.creator || '',
  gorselLisans: lisansAdi(r.license, r.license_version), gorselLisansUrl: r.license_url || '',
});

// d: { slug, baslik, etiketler, kategori, kaynakUrl, kaynakAd, gorselAra, anahtar }
async function gorselBul(dir, S, d, log = () => {}) {
  const kullanilan = kayitOku(dir);
  const ekle = (id) => { kullanilan.push(id); kayitYaz(dir, kullanilan); };
  // 1) Kaynak kurumun fotoğrafı
  if (d.kaynakUrl && S.kaynakGorsel !== false) {
    try {
      const det = await K.detayGetir(d.kaynakUrl);
      if (det.gorsel && !kullanilan.includes(det.gorsel)) {
        const g = await indir(dir, d.slug, det.gorsel);
        ekle(det.gorsel);
        return { gorsel: g, gorselKaynak: d.kaynakAd || new URL(d.kaynakUrl).hostname, gorselKaynakUrl: d.kaynakUrl };
      }
    } catch (e) { log(`    kaynak görseli alınamadı: ${e.message}`); }
  }
  if (S.stokGorsel === false) return null;
  // 2) Openverse
  for (const q of sorgular(d)) {
    let sonuc = [];
    try { sonuc = await openverse(q); } catch (e) { log(`    Openverse (${q}): ${e.message}`); break; }
    for (const r of sonuc.filter((x) => !kullanilan.includes(x.id)).slice(0, 4)) {
      try { const g = await indir(dir, d.slug, r.url); ekle(r.id); log(`    görsel: "${q}" → ${r.creator} (${r.license})`); return lisansli(g, r); } catch { /* sıradaki */ }
    }
  }
  // 3) Havuz
  const anahtarlar = [d.anahtar, d.kategori, 'gundem'].filter(Boolean);
  const aday = anahtarlar.flatMap((a) => HAVUZ[a] || []);
  const sirali = [...aday.filter((r) => !kullanilan.includes(r.id)), ...aday];
  for (const r of sirali.slice(0, 6)) {
    try { const g = await indir(dir, d.slug, r.url); ekle(r.id); log(`    görsel (havuz): ${r.creator}`); return lisansli(g, r); } catch { /* sıradaki */ }
  }
  return null;
}

// Görseli olmayan (veya dosyası kayıp) tüm yazılara görsel ekler.
async function gorselTamamla(dir, S, { log = console.log, enFazla = 40 } = {}) {
  const icerik = path.join(dir, 'icerik');
  let sayi = 0;
  for (const f of fs.readdirSync(icerik).filter((x) => x.endsWith('.md')).sort().reverse()) {
    if (sayi >= enFazla) break;
    const dosya = path.join(icerik, f);
    const ham = fs.readFileSync(dosya, 'utf8').replace(/\r\n/g, '\n');
    const { data: d } = L.parseFrontMatter(ham);
    if (d.gorsel && fs.existsSync(path.join(dir, 'statik', d.gorsel))) continue;
    if (d.tur === 'bulten') continue;
    const slug = d.slug || L.slugify(f.replace(/\.md$/, '').replace(/^\d{4}-\d{2}-\d{2}-/, ''));
    const anahtar = d.tur === 'servis' ? ['hava-durumu', 'yol-durumu', 'nobetci-eczaneler'].find((a) => slug.includes(a)) : undefined;
    const g = await gorselBul(dir, S, { slug, baslik: d.baslik, etiketler: d.etiketler, kategori: d.kategori, kaynakUrl: d.kaynakUrl, kaynakAd: d.kaynakAd, gorselAra: d.gorselAra, anahtar }, log);
    if (!g) { log(`  ⚠ ${f}: görsel bulunamadı, otomatik kapak kalacak.`); continue; }
    const satirlar = Object.entries(g).map(([k, v]) => `${k}: ${String(v).replace(/\n/g, ' ')}`).join('\n');
    const yeni = ham.replace(/^---\n([\s\S]*?)\n---/, (m, fm) => `---\n${fm.split('\n').filter((l) => !/^gorsel(Kaynak|KaynakUrl|Lisans|LisansUrl|Yazar|Temsili)?:/.test(l)).join('\n')}\n${satirlar}\n---`);
    fs.writeFileSync(dosya, yeni);
    sayi++;
    log(`• görsel eklendi: ${f} → ${g.gorsel}`);
  }
  return sayi;
}

module.exports = { gorselBul, gorselTamamla, sorgular, openverse, boyut };

if (require.main === module) {
  const KOK = path.resolve(__dirname, '..');
  const hedef = process.argv[2];
  (async () => {
    for (const d of hedef ? [hedef] : fs.readdirSync(KOK).filter((x) => fs.existsSync(path.join(KOK, x, 'site.json')))) {
      const dir = path.join(KOK, d);
      const S = JSON.parse(fs.readFileSync(path.join(dir, 'site.json'), 'utf8'));
      console.log(`${d}: ${await gorselTamamla(dir, S)} yazıya görsel eklendi.`);
    }
  })();
}
