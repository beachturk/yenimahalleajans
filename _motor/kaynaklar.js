// Gerçek kaynaklardan içerik toplama (bağımlılıksız).
//  - rss   : RSS/Atom akışı
//  - sayfa : Duyuru/haber listesi sayfası. Önce sayfada RSS bağlantısı aranır,
//            yoksa sayfadaki haber/duyuru bağlantıları çıkarılır.
//  - Hava durumu: Open-Meteo (anahtar gerektirmez)
//  - Nöbetçi eczane: eczacı odası sayfasından ilçeye ait satırlar
// Hiçbir kaynak, haber metni uydurmaz; yalnızca kaynakta yazanları toplar.
'use strict';

const UA = 'Mozilla/5.0 (compatible; YerelHaberBot/1.0; +bilgi icin site iletisim sayfasi)';
const ZAMAN_ASIMI = 12000;

async function getir(url, { tur = 'text' } = {}) {
  const r = await fetch(url, { headers: { 'user-agent': UA, accept: '*/*', 'accept-language': 'tr-TR,tr;q=0.9' }, redirect: 'follow', signal: AbortSignal.timeout(ZAMAN_ASIMI) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  if (tur === 'json') return r.json();
  // Bazı kamu siteleri windows-1254 kullanır.
  const buf = Buffer.from(await r.arrayBuffer());
  const ct = (r.headers.get('content-type') || '').toLowerCase();
  const bas = buf.slice(0, 2000).toString('latin1').toLowerCase();
  const kod = /1254|iso-8859-9/.test(ct + bas) ? 'windows-1254' : 'utf-8';
  try { return new TextDecoder(kod).decode(buf); } catch { return buf.toString('utf8'); }
}

const varlik = (s) => String(s || '')
  .replace(/<!\[CDATA\[|\]\]>/g, '')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
const duzMetin = (html) => varlik(String(html || '').replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

// Türkçe büyük/küçük harf ve aksan farkını yok sayan karşılaştırma
const sade = (s) => String(s || '').toLocaleLowerCase('tr-TR')
  .replace(/ı/g, 'i').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ç/g, 'c').replace(/â/g, 'a').replace(/î/g, 'i').replace(/û/g, 'u');
function icerirMi(metin, kelimeler) {
  const t = ` ${sade(metin).replace(/[^a-z0-9]+/g, ' ')} `;
  return kelimeler.some((k) => t.includes(` ${sade(k).replace(/[^a-z0-9]+/g, ' ').trim()}`));
}

function rssCoz(xml) {
  const al = (s, t) => { const m = s.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`, 'i')); return m ? duzMetin(m[1]) : ''; };
  const ogeler = [...xml.matchAll(/<item[\s\S]*?<\/item>/gi)].map((m) => m[0]);
  const girdiler = ogeler.length ? ogeler : [...xml.matchAll(/<entry[\s\S]*?<\/entry>/gi)].map((m) => m[0]);
  return girdiler.map((s) => {
    let link = al(s, 'link');
    if (!link) { const m = s.match(/<link[^>]*href="([^"]+)"/i); link = m ? m[1] : ''; }
    return { baslik: al(s, 'title'), link: link.trim(), ozet: (al(s, 'description') || al(s, 'summary') || al(s, 'content')).slice(0, 1500), tarih: al(s, 'pubDate') || al(s, 'updated') || al(s, 'published') };
  }).filter((o) => o.baslik && o.link);
}

function rssBagintisiBul(html, taban) {
  const m = html.match(/<link[^>]+type=["']application\/(?:rss|atom)\+xml["'][^>]*>/i);
  if (!m) return null;
  const h = m[0].match(/href=["']([^"']+)["']/i);
  return h ? new URL(varlik(h[1]), taban).href : null;
}

function baglantilariCikar(html, taban, desen, metinDesen) {
  const host = new URL(taban).host.replace(/^www\./, '');
  const re = new RegExp(desen || '(haber|duyuru|etkinlik|kesinti|ilan|basin|bulten)', 'i');
  const goruldu = new Set();
  const sonuc = [];
  for (const m of html.matchAll(/<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    let url;
    try { url = new URL(varlik(m[1]), taban); } catch { continue; }
    if (!/^https?:$/.test(url.protocol) || url.host.replace(/^www\./, '') !== host) continue;
    if (!re.test(url.pathname + url.search) || /\.(pdf|jpe?g|png|docx?|xlsx?|zip)$/i.test(url.pathname)) continue;
    let baslik = duzMetin(m[2]);
    if (baslik.length < 20) { const t = m[0].match(/title=["']([^"']{20,})["']/i); baslik = t ? duzMetin(t[1]) : baslik; }
    if (baslik.length < 20 || baslik.length > 250 || /devam|tümü|tumu|daha fazla|detay/i.test(baslik) && baslik.length < 30) continue;
    if (metinDesen && !new RegExp(metinDesen).test(baslik)) continue;
    baslik = baslik.replace(/^\d{2}\.\d{2}\.\d{4}\s*/, '');
    const anahtar = url.href.replace(/\/$/, '');
    if (goruldu.has(anahtar)) continue;
    goruldu.add(anahtar);
    sonuc.push({ baslik, link: url.href, ozet: '', tarih: '' });
  }
  return sonuc;
}

// Kaynak haberin sayfasından ana metni çıkarır (AI'ye yalnızca bu metin verilir).
async function detayGetir(url) {
  const html = await getir(url);
  const meta = (ad) => { const m = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${ad}["'][^>]*content=["']([^"']+)["']`, 'i')) || html.match(new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["']${ad}["']`, 'i')); return m ? varlik(m[1]) : ''; };
  const govdeHTML = (html.match(/<article[\s\S]*?<\/article>/i) || html.match(/<main[\s\S]*?<\/main>/i) || [html])[0];
  const paragraflar = [...govdeHTML.matchAll(/<(p|li|h2|h3|td)\b[^>]*>([\s\S]*?)<\/\1>/gi)].map((m) => duzMetin(m[2])).filter((t) => t.length > 25);
  let metin = [...new Set(paragraflar)].join('\n').slice(0, 6000);
  if (metin.length < 150) {
    // Paragraf etiketi kullanmayan siteler: "icerik/content/detay" sınıflı kutunun metni
    const i = html.search(/class=["'][^"']*\b(icerik|content-text|haber-detay|news-detail|detay)\b/i);
    if (i > -1) { const t = duzMetin(html.slice(i, i + 8000).replace(/^[^>]*>/, '')).slice(0, 3000); if (t.length > metin.length) metin = t; }
  }
  let gorsel = meta('og:image') || meta('twitter:image');
  try { gorsel = gorsel ? new URL(gorsel, url).href : ''; } catch { gorsel = ''; }
  return { metin, aciklama: meta('og:description') || meta('description'), tarih: meta('article:published_time'), baslik: meta('og:title'), gorsel };
}

// Tek bir kaynaktan aday öğeleri getirir.
async function kaynaktanOgeler(k) {
  if (k.tur === 'rss') return { ogeler: rssCoz(await getir(k.url)), yontem: 'rss' };
  const hatalar = [];
  for (const u of [].concat(k.url)) {
    try {
      const html = await getir(u);
      const rss = rssBagintisiBul(html, u);
      if (rss) { try { const o = rssCoz(await getir(rss)); if (o.length) return { ogeler: o, yontem: `rss (${rss})` }; } catch (e) { hatalar.push(`${rss}: ${e.message}`); } }
      const o = baglantilariCikar(html, u, k.desen, k.metinDesen);
      if (o.length) return { ogeler: o, yontem: `sayfa (${u})` };
      hatalar.push(`${u}: bağlantı bulunamadı`);
    } catch (e) { hatalar.push(`${u}: ${e.message}`); }
  }
  throw new Error(hatalar.join(' | '));
}

// Kaynak sayfada habere dönüştürülebilecek gerçek metin var mı? Çerez/KVKK metni, erişilebilirlik araçları,
// menü ve hizmet bağlantısı listeleri atılır; geriye yalnızca haber cümleleri kalır. Böylece içeriği olmayan
// sayfalar için "X sayfası yayımlandı / sitede yer aldı" türü boş haberler yazılmaz.
const KALIP = /(cerez|cookie|kisisel veri|kvkk|6698|gizlilik|aydinlatma metni|erisilebilirlik|yazi boyutu|kontrast|ekran okuyucu|yerel depolama|tarayici|haklari saklidir|ruhsati icin gerekli|gerekli evrak|site haritasi|resmi (web|internet) sitesi|e ?bulten|copyright)/;
function anlamliMetin(metin, baslik = '') {
  const b = sade(baslik).replace(/[^a-z0-9]+/g, ' ').trim();
  const goruldu = new Set();
  const cumleTamam = (c) => {
    const s = sade(c);
    const kelimeler = c.split(' ').filter((w) => /[a-zçğıöşüâîû]/i.test(w));
    const buyuk = kelimeler.filter((w) => /^["'“‘(]?[A-ZÇĞİÖŞÜ]/.test(w)).length;
    if (c.length < 40 || kelimeler.length < 6 || KALIP.test(s)) return false;
    return buyuk / kelimeler.length <= 0.6; // Büyük harfle başlayan kelimeler çoğunluktaysa menü/başlık listesidir
  };
  const satirlar = [];
  for (const satir of String(metin || '').split('\n')) {
    const tutulan = satir.replace(/\s+/g, ' ').trim().split(/(?<=[.!?…])\s+(?=["'“(]?[A-ZÇĞİÖŞÜ0-9])/).filter(cumleTamam).join(' ');
    const a = sade(tutulan).replace(/[^a-z0-9]+/g, ' ').trim();
    if (tutulan.length < 60 || goruldu.has(a) || (b && b.includes(a))) continue;
    goruldu.add(a);
    satirlar.push(tutulan);
  }
  return satirlar.join('\n');
}
// Kaynak tarihi çok eskiyse (ör. geçmiş yılların kutlama mesajları) ya da başlıktaki en yeni yıl geçmiş bir yılsa atlanır.
function eskiMi(o, d, gun = 60) {
  const t = Date.parse((d && d.tarih) || o.tarih || '');
  if (!Number.isNaN(t) && Date.now() - t > gun * 864e5) return true;
  const yillar = (String(o.baslik || '').match(/\b(19|20)\d{2}\b/g) || []).map(Number);
  return yillar.length > 0 && Math.max(...yillar) < new Date().getFullYear();
}

// Tüm kaynaklardan, ilçeyle ilgili ve daha önce kullanılmamış adayları toplar.
// Dönen her aday: { kaynakAd, baslik, link, ozet, metin }
async function adaylariTopla(S, kullanilan = new Set(), { enFazla = 5, log = () => {} } = {}) {
  const kelimeler = [S.ilce, ...(S.anahtarKelimeler || [])];
  const adaylar = [];
  for (const k of S.kaynaklar || []) {
    if (k.aktif === false || adaylar.length >= enFazla) continue;
    let ogeler;
    try { ({ ogeler } = await kaynaktanOgeler(k)); } catch (e) { log(`  ⚠ ${k.ad}: okunamadı (${e.message.slice(0, 160)})`); continue; }
    let detaySayisi = 0;
    for (const o of ogeler.slice(0, 15)) {
      if (adaylar.length >= enFazla) break;
      if (kullanilan.has(o.link)) continue;
      if (k.konu && !icerirMi(`${o.baslik} ${o.ozet}`, k.konu)) continue;
      let ilgili = !k.ilceFiltresi || icerirMi(`${o.baslik} ${o.ozet}`, kelimeler);
      let d = null;
      if (!ilgili && detaySayisi >= 4) continue;
      try { detaySayisi++; d = await detayGetir(o.link); } catch (e) { continue; }
      if (!ilgili) ilgili = icerirMi(d.metin, kelimeler);
      if (!ilgili) continue;
      // Menü, çerez/KVKK, erişilebilirlik ve hizmet listesi satırları atılır; geriye gerçek haber cümleleri kalmalı.
      const metin = anlamliMetin([o.ozet, d.aciklama, d.metin].filter(Boolean).join('\n'), o.baslik);
      if (metin.length < (k.enAzMetin || 200)) { log(`  · ${k.ad}: "${o.baslik.slice(0, 70)}" atlandı (sayfada haber metni yok)`); continue; }
      if (eskiMi(o, d, k.enEskiGun || 60)) { log(`  · ${k.ad}: "${o.baslik.slice(0, 70)}" atlandı (eski tarihli)`); continue; }
      adaylar.push({ kaynakAd: k.ad, baslik: o.baslik, link: o.link, ozet: o.ozet, metin: metin.slice(0, 6000), kategori: k.kategori, gorsel: d.gorsel || '' });
    }
  }
  return adaylar;
}

// ---- Hava durumu (Open-Meteo) ----
const HAVA_KOD = { 0: 'açık', 1: 'az bulutlu', 2: 'parçalı bulutlu', 3: 'kapalı', 45: 'sisli', 48: 'kırağı ve sis', 51: 'hafif çisenti', 53: 'çisenti', 55: 'yoğun çisenti', 56: 'donan çisenti', 57: 'donan çisenti', 61: 'hafif yağmurlu', 63: 'yağmurlu', 65: 'kuvvetli yağmurlu', 66: 'donan yağmur', 67: 'donan yağmur', 71: 'hafif kar yağışlı', 73: 'kar yağışlı', 75: 'yoğun kar yağışlı', 77: 'kar taneli', 80: 'hafif sağanak', 81: 'sağanak', 82: 'kuvvetli sağanak', 85: 'kar sağanağı', 86: 'yoğun kar sağanağı', 95: 'gök gürültülü sağanak', 96: 'dolu ihtimalli fırtına', 99: 'dolu ihtimalli fırtına' };
async function havaDurumu(S) {
  const h = S.servis && S.servis.hava;
  if (!h) return null;
  const u = `https://api.open-meteo.com/v1/forecast?latitude=${h.enlem}&longitude=${h.boylam}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max&timezone=Europe%2FIstanbul&forecast_days=3`;
  const j = await getir(u, { tur: 'json' });
  const d = j.daily;
  return d.time.map((t, i) => ({ tarih: t, durum: HAVA_KOD[d.weather_code[i]] || 'değişken', enYuksek: Math.round(d.temperature_2m_max[i]), enDusuk: Math.round(d.temperature_2m_min[i]), yagis: d.precipitation_probability_max[i], ruzgar: Math.round(d.wind_speed_10m_max[i]) }));
}

// ---- Nöbetçi eczaneler ----
// Eczacı odası sayfasında ilçe adını ve "eczane" kelimesini birlikte içeren satırları çıkarır.
async function nobetciEczaneler(S) {
  const e = S.servis && S.servis.eczane;
  if (!e || e.aktif === false) return null;
  let html = '', url = '';
  const hatalar = [];
  // Ankara Eczacı Odası listeyi sayfa açıldıktan sonra kendi JSON adresinden yüklüyor; önce onu dene.
  // GitHub sunucuları eczacı odasına doğrudan erişemezse sitenin kendi sunucusundaki eczane-veri.php aracı kullanılır.
  const aeo = [].concat(e.url).some((u) => /aeo\.org\.tr/.test(u));
  const apiler = e.api ? [e.api] : aeo ? [`${S.url}/eczane-veri.php`, 'https://www.aeo.org.tr/getPharmacies/{tarih}'] : [];
  for (const api of apiler) {
    const gun = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date());
    const u = api.replace('{tarih}', gun);
    try {
      const r = await fetch(u, { headers: { 'user-agent': UA, accept: 'application/json', 'x-requested-with': 'XMLHttpRequest', referer: [].concat(e.url)[0] }, signal: AbortSignal.timeout(ZAMAN_ASIMI) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = await r.json();
      // Her eczane kartı class="text" ile başlıyor; adres "İlçe/ANKARA" biçiminde.
      const kartlar = String(j.html || '').split(/class="text"/).slice(1).map((k) => duzMetin('<x ' + k).replace(/Yol Tarifi[\s\S]*$/i, '').trim());
      const ilce = new RegExp(`${S.ilce}\\s*/\\s*ANKARA`, 'i');
      const liste = [...new Set(kartlar.filter((t) => /ECZANE/i.test(t) && ilce.test(t)).map((t) => t.slice(0, 300)))];
      if (liste.length) return { kaynak: e.ad, url: [].concat(e.url)[0], liste: liste.slice(0, 20) };
      hatalar.push(`${u}: ilçede eczane yok`);
    } catch (x) { hatalar.push(`${u}: ${x.message}`); }
  }
  for (const u of [].concat(e.url)) { try { html = await getir(u); url = u; break; } catch (x) { hatalar.push(`${u}: ${x.message}`); } }
  if (!html) throw new Error(hatalar.join(' | '));
  const bloklar = [...html.matchAll(/<(tr|li|div|article)\b[^>]*>([\s\S]*?)<\/\1>/gi)].map((m) => duzMetin(m[2]))
    .filter((t) => t.length > 20 && t.length < 400 && /eczane/i.test(t) && icerirMi(t, [S.ilce, ...(e.ekKelimeler || [])]));
  // İç içe bloklardan en kısa ve benzersiz olanları tut
  const sirali = [...new Set(bloklar)].sort((a, b) => a.length - b.length);
  const secilen = [];
  for (const b of sirali) if (!secilen.some((s) => b.includes(s))) secilen.push(b);
  return { kaynak: e.ad, url, liste: secilen.slice(0, 20) };
}

// Kaynak kurumun basın fotoğrafını indirir (yalnızca jpg/png/webp, 15KB-5MB).
async function gorselIndir(url, hedef) {
  const r = await fetch(url, { headers: { 'user-agent': UA }, redirect: 'follow', signal: AbortSignal.timeout(ZAMAN_ASIMI) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const ct = (r.headers.get('content-type') || '').toLowerCase();
  const uz = /png/.test(ct) ? 'png' : /webp/.test(ct) ? 'webp' : /jpe?g/.test(ct) ? 'jpg' : '';
  if (!uz) throw new Error('görsel değil');
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length < 15000 || buf.length > 5e6) throw new Error('boyut uygun değil');
  const yol = `${hedef}.${uz}`;
  require('fs').writeFileSync(yol, buf);
  return yol;
}

module.exports = { gorselIndir, getir, rssCoz, baglantilariCikar, detayGetir, kaynaktanOgeler, adaylariTopla, havaDurumu, nobetciEczaneler, icerirMi };
