#!/usr/bin/env node
// Günlük otomatik yayın. Her site için günde 4 yazı:
//  1) Hava durumu, yol/ulaşım/kesinti durumu ve nöbetçi eczaneler: veriler kaynaklardan toplanır
//     (Open-Meteo, kurum duyuruları, eczacı odası), yazıyı yapay zekâ veri dışına çıkmadan yazar.
//  2) 1 ilçe haberi: "kaynaklar" listesindeki resmî duyurulardan ilçeyle ilgili olan, kaynak belirtilerek
//     özgün habere çevrilir. Kaynakta yeni duyuru yoksa kuyruk/ klasöründeki ilk rehber taslağı yayına alınır.
//  Tüm yapay zekâ istekleri tek bir Message Batch olarak gönderilir (site.json yapayZeka.batch).
//  Eski servis sayfaları build sırasında noindex yapılır (ince/yinelenen içerik önlemi).
// Ardından siteyi derler ve (isteğe bağlı) IndexNow ile arama motorlarına bildirir.
//
// Kullanım:
//   node _motor/gunluk-yayin.js --tum            (tüm siteler)
//   node _motor/gunluk-yayin.js yenimahalleajans.com --ping
'use strict';
const fs = require('fs');
const path = require('path');
const L = require('./lib');
const { build, siteListesi } = require('./build');

const KOK = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const PING = args.includes('--ping');
const hedefler = args.includes('--tum') ? siteListesi() : args.filter((a) => !a.startsWith('--'));
if (!hedefler.length) { console.error('Kullanım: node _motor/gunluk-yayin.js <alanadi>|--tum [--ping]'); process.exit(1); }

const bugunTR = (d = new Date()) => L.isoTR(d).slice(0, 10);
// Yayın saati: site.json yayinSaatleri {"hava-durumu":"07:00",...}. Saat geçtiyse şimdiki zaman kullanılır.
// Build ileri tarihli yazıları zamanı gelene kadar yayımlamaz; saatlik derleme işi onları sırayla açar.
function yayinZamani(S, anahtar) {
  const simdi = L.isoTR(new Date()).slice(0, 16).replace('T', ' ');
  const saat = (S.yayinSaatleri || {})[anahtar];
  if (!saat) return simdi;
  const hedef = `${bugunTR()} ${saat}`;
  return hedef > simdi ? hedef : simdi;
}

function setFM(raw, key, val) {
  const re = new RegExp(`^${key}:.*$`, 'm');
  return re.test(raw) ? raw.replace(re, `${key}: ${val}`) : raw.replace(/^---\n/, `---\n${key}: ${val}\n`);
}

function kuyruktanYayinla(dir, S) {
  const kuyruk = path.join(dir, 'kuyruk');
  if (!fs.existsSync(kuyruk)) return null;
  const dosyalar = fs.readdirSync(kuyruk).filter((f) => f.endsWith('.md')).sort();
  if (!dosyalar.length) return null;
  const f = dosyalar[0];
  let raw = fs.readFileSync(path.join(kuyruk, f), 'utf8').replace(/\r\n/g, '\n');
  const { data } = L.parseFrontMatter(raw);
  // Cron yayın saatinde çalışır; haber o anın tarihiyle yayınlanır.
  const tarih = yayinZamani(S, 'haber');
  raw = setFM(raw, 'tarih', tarih);
  const slug = data.slug || L.slugify(f.replace(/\.md$/, '').replace(/^\d+-/, '')) || L.slugify(data.baslik);
  const hedef = path.join(dir, 'icerik', `${bugunTR()}-${slug}.md`);
  fs.writeFileSync(hedef, raw);
  fs.unlinkSync(path.join(kuyruk, f));
  return { kaynak: 'kuyruk', dosya: path.relative(KOK, hedef), slug };
}

// --- Yapay zekâ ile üretim ---
const K = require('./kaynaklar');

function sonYayinlar(dir, n = 60) {
  const icerik = path.join(dir, 'icerik');
  return fs.readdirSync(icerik).filter((f) => f.endsWith('.md')).sort().reverse().slice(0, n)
    .map((f) => L.parseFrontMatter(fs.readFileSync(path.join(icerik, f), 'utf8')).data);
}

// Claude API. ai.batch=true ise Message Batches API kullanılır (yaklaşık yarı fiyat, sonuç genelde dakikalar içinde gelir).
const API = 'https://api.anthropic.com/v1';
const apiBaslik = () => ({ 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' });
const jsonCoz = (metin) => { metin = metin.replace(/^```(json)?|```$/gm, '').trim(); return JSON.parse(metin.slice(metin.indexOf('{'), metin.lastIndexOf('}') + 1)); };
async function tekIste(params) {
  const r = await fetch(`${API}/messages`, { method: 'POST', headers: apiBaslik(), body: JSON.stringify(params) });
  if (!r.ok) throw new Error(`Yapay zekâ isteği başarısız: ${r.status} ${(await r.text()).slice(0, 200)}`);
  return (await r.json()).content.map((c) => c.text || '').join('');
}
const aiParams = (istem, ai) => ({ model: ai.model || process.env.AI_MODEL || 'claude-haiku-5-5', max_tokens: Math.max(ai.maxToken || 0, 8000) /* düşük sınır yazıyı yarıda kesip JSON'u bozuyordu; yalnızca kullanılan token ücretlenir */, messages: [{ role: 'user', content: istem }] });
async function yapayZekaIste(istem, ai) { return (await topluIste([istem], ai))[0]; }
// Birden çok istemi tek seferde gönderir. ai.batch=true ise hepsi tek bir Message Batch olur (yaklaşık yarı fiyat).
// Dönen dizide her eleman çözülmüş JSON ya da Error'dur.
async function topluIste(istemler, ai) {
  const sonuc = new Array(istemler.length).fill(null);
  if (ai.batch && istemler.length) {
    try {
      const metinler = await batchIste(istemler.map((x) => aiParams(x, ai)), ai);
      metinler.forEach((m, i) => { if (m != null) { try { sonuc[i] = jsonCoz(m); } catch (e) { sonuc[i] = null; } } });
    } catch (e) { console.log(`  ⚠ batch başarısız (${e.message}); normal istekle devam.`); }
  }
  for (let i = 0; i < istemler.length; i++) {
    if (sonuc[i]) continue;
    try { sonuc[i] = jsonCoz(await tekIste(aiParams(istemler[i], ai))); } catch (e) { sonuc[i] = e; }
  }
  return sonuc;
}
async function batchIste(paramlar, ai) {
  const r = await fetch(`${API}/messages/batches`, { method: 'POST', headers: apiBaslik(), body: JSON.stringify({ requests: paramlar.map((params, i) => ({ custom_id: `istem-${i}`, params })) }) });
  if (!r.ok) throw new Error(`batch oluşturulamadı: ${r.status} ${(await r.text()).slice(0, 200)}`);
  const { id } = await r.json();
  console.log(`  batch gönderildi (${paramlar.length} istek), sonuç bekleniyor…`);
  const bitis = Date.now() + (ai.batchBekleDk || 30) * 60000;
  let b;
  do {
    await new Promise((ok) => setTimeout(ok, 20000));
    b = await (await fetch(`${API}/messages/batches/${id}`, { headers: apiBaslik() })).json();
  } while (b.processing_status !== 'ended' && Date.now() < bitis);
  if (b.processing_status !== 'ended') { await fetch(`${API}/messages/batches/${id}/cancel`, { method: 'POST', headers: apiBaslik() }).catch(() => {}); throw new Error('zaman aşımı'); }
  const satirlar = (await (await fetch(b.results_url, { headers: apiBaslik() })).text()).trim().split('\n').filter(Boolean).map((x) => JSON.parse(x));
  return paramlar.map((_, i) => { const x = satirlar.find((y) => y.custom_id === `istem-${i}`); return x && x.result.type === 'succeeded' ? x.result.message.content.map((c) => c.text || '').join('') : null; });
}

const temiz = (s) => String(s || '').replace(/\n/g, ' ').trim();

function haberYaz(dir, S, h, { kaynak, taslak, zaman } = {}) {
  const ai = S.yapayZeka || {};
  let slug = L.slugify(h.baslik);
  const hedef = (sl) => path.join(dir, 'icerik', `${bugunTR()}-${sl}.md`);
  if (fs.existsSync(hedef(slug))) slug = `${slug}-${Date.now().toString(36).slice(-4)}`;
  const md = `---
baslik: ${temiz(h.baslik)}
spot: ${temiz(h.spot)}
tarih: ${zaman || L.isoTR(new Date()).slice(0, 16).replace('T', ' ')}
kategori: ${S.kategoriler.some((k) => k.slug === h.kategori) ? h.kategori : 'gundem'}
yazar: ${ai.yazar || S.yazarlar[0].id}
gorselAlt: ${temiz(h.gorselAlt || h.baslik)}
${h.gorsel ? ['gorsel', 'gorselKaynak', 'gorselKaynakUrl', 'gorselYazar', 'gorselLisans', 'gorselLisansUrl', 'gorselTemsili'].filter((k) => h[k]).map((k) => `${k}: ${temiz(h[k])}\n`).join('') : ''}${h.gorselAra ? `gorselAra: ${temiz(h.gorselAra)}\n` : ''}etiketler: ${(h.etiketler || []).map(temiz).join(', ')}
${kaynak ? `kaynakUrl: ${kaynak.link}\nkaynakAd: ${temiz(kaynak.kaynakAd)}\n` : ''}${taslak ? 'taslak: evet\n' : ''}---
${h.govde.trim()}
${kaynak ? `\n*Kaynak: ${kaynak.kaynakAd}, [${temiz(kaynak.baslik)}](${kaynak.link})*\n` : ''}`;
  fs.writeFileSync(hedef(slug), md);
  return { dosya: path.relative(KOK, hedef(slug)), slug, taslak };
}

const KURALLAR = (S) => `Kurallar: başlık 60-90 karakter ve ilçe adını içersin; spot 120-155 karakter; gövde en az 3 adet "## " ara başlık içersin; paragraflar kısa olsun; kategori şu listeden biri olsun: ${S.kategoriler.map((k) => k.slug).join(', ')}.
YALNIZCA şu JSON'u döndür: {"baslik":"","spot":"","kategori":"","etiketler":["",""],"gorselAlt":"","gorselAra":"konuyu anlatan 2-4 kelimelik İNGİLİZCE stok fotoğraf arama ifadesi (kişi veya kurum adı yok, ör. \"school classroom\")","govde":"markdown"}`;

// Boş kaynak koruması: yapay zekâ "atla" dediyse ya da yazdığı metin kaynağın içeriksizliğini anlatıyorsa
// ("... sayfası yayımlandı", "ayrıntılar yer almıyor", çerez/menü metni) haber yayımlanmaz ve bağlantı bir daha denenmez.
const BOS_BASLIK = /(sayfa(sı|si|sını|sini|da|sında)?\s[^.]{0,40}?(yayımla|yayınla|yer al|sitede)|ayrıntı(sı|ları|lara|lar)?\s+([^.]{0,25}\s)?(yer alm|yer verilm|bulunm|paylaşılm|verilm)|(bilgi|içerik|ayrıntı)\s+(bulunmuyor|bulunmadı|yer almıyor|yer almadı|paylaşılmadı))/i;
const BOS_GOVDE = /(çerez|gizlilik politika|erişilebilirlik|menü|hizmet bağlantı|tam metnine ulaşılamadı)/i;
const EKSIK = /(yer almıyor|yer almadı|bulunmuyor|bulunmadı|belirtilmiyor|belirtilmedi|paylaşılmadı|yer verilmedi|ulaşılamadı|açıklanmadı)/gi;
const bosHaberMi = (y) => !!y.atla || BOS_BASLIK.test(`${y.baslik || ''} ${y.spot || ''}`) || BOS_GOVDE.test(y.govde || '') || (String(y.govde || '').match(EKSIK) || []).length >= 5;
const ATLANAN = (dir) => path.join(dir, 'kuyruk', '.atlanan-kaynaklar.txt');
const atlananlar = (dir) => (fs.existsSync(ATLANAN(dir)) ? fs.readFileSync(ATLANAN(dir), 'utf8').split('\n').map((x) => x.trim()).filter(Boolean) : []);
const atlananEkle = (dir, url) => { try { fs.mkdirSync(path.dirname(ATLANAN(dir)), { recursive: true }); fs.appendFileSync(ATLANAN(dir), `${url}\n`); } catch (e) { /* yazılamazsa bir sonraki çalıştırmada yine elenir */ } };
// Yayından kaldırılan haberler (_motor/kaldirilan.txt): bugünün haber sayısına katılmaz.
const kaldirilanlar = () => { const p = path.join(__dirname, 'kaldirilan.txt'); return fs.existsSync(p) ? fs.readFileSync(p, 'utf8').split(/\r?\n/).map((x) => x.trim()).filter(Boolean) : []; };

// Gerçek bir kaynak duyurudan özgün haber
function kaynakIstem(S, aday) {
  return `Sen ${S.name} adlı, Ankara ${S.ilce} odaklı yerel haber sitesinin editörüsün. Türkçe, AP tarzı, tarafsız ve sade yaz.

Aşağıdaki RESMÎ KAYNAK metnini temel alarak ÖZGÜN bir haber yaz.
- Kaynakta olmayan hiçbir bilgi, rakam, isim, tarih, saat, adres veya alıntı EKLEME. Emin olmadığın şeyi yazma.
- Kaynak metni kopyalama; kendi cümlelerinle yeniden yaz. Doğrudan alıntı gerekiyorsa tırnak içinde ve kısa olsun.
- Metnin ilk paragrafında kaynağı adıyla belirt (ör. "${aday.kaynakAd}'nın açıklamasına göre").
- Haberin ${S.ilce} ile bağlantısını (mahalle, hizmet, etki) kaynakta yazdığı kadarıyla öne çıkar.
- Kaynak metin yetersizse, haberi kısa tut (250-400 kelime). Yeterliyse 400-700 kelime.
- Kaynakta gerçekleşmiş ya da duyurulan somut bir olay, karar veya hizmet bilgisi yoksa (yalnızca başlık, menü, çerez/KVKK metni, hizmet bağlantıları ya da "ayrıntı yok" durumu) HABER YAZMA; yalnızca {"atla":true,"neden":"kısa açıklama"} döndür. Bir sayfanın yayımlanmasını, sitede yer almasını ya da içeriğinin eksik olmasını asla haber konusu yapma.

KAYNAK: ${aday.kaynakAd}
BAŞLIK: ${aday.baslik}
BAĞLANTI: ${aday.link}
METİN:
${aday.metin}

${KURALLAR(S)}`;
}
async function kaynakSonuc(dir, S, aday, h) {
  const ai = S.yapayZeka || {};
  if (aday.kategori && !h.kategori) h.kategori = aday.kategori;
  // Görsel: kaynağın gerçek haber fotoğrafı (logo/afiş elenir), yoksa lisanslı stok fotoğraf, yoksa havuz.
  try {
    const g = await require('./gorsel').gorselBul(dir, S, { slug: `${bugunTR()}-${L.slugify(h.baslik).slice(0, 60)}`, baslik: h.baslik, etiketler: h.etiketler, kategori: h.kategori, kaynakUrl: aday.link, kaynakAd: aday.kaynakAd, gorselAra: h.gorselAra }, console.log);
    if (g) Object.assign(h, g);
  } catch (e) { console.log(`    görsel bulunamadı: ${e.message}`); }
  return haberYaz(dir, S, h, { zaman: yayinZamani(S, 'haber'), kaynak: aday, taslak: ai.kaynakliTaslak === true || ai.dogrudanYayinla === false });
}

// Kaynak yokken: olay uydurmayan rehber içerik
async function rehberHaber(dir, S) {
  const ai = S.yapayZeka || {};
  const oncekiler = sonYayinlar(dir, 30);
  const istem = `Sen ${S.name} adlı, Ankara ${S.ilce} odaklı yerel haber sitesinin editörüsün. ${S.ilce} sakinlerine faydalı, zamandan bağımsız bir REHBER içerik yaz (resmî işlemler, sağlık, ulaşım, mevsimsel öneriler). Gerçekleşmiş bir OLAY, kişi adı, alıntı, rakam veya tarih UYDURMA; doğrulanamayacak somut iddiada bulunma. 400-700 kelime.
Son yayımlanan başlıklar (tekrar etme): ${oncekiler.slice(0, 20).map((d) => d.baslik).join(' | ')}
${KURALLAR(S)}`;
  return haberYaz(dir, S, await yapayZekaIste(istem, ai), { taslak: ai.dogrudanYayinla === false });
}

// --- Günlük servis yazıları: hava durumu, yol durumu, nöbetçi eczaneler ---
// Veriler kaynaklardan toplanır, yazıyı yapay zekâ yazar (veri dışına çıkmadan). API yoksa veri sayfası yayımlanır.
// Her biri "tur: servis" olarak işaretlenir; build eski servis sayfalarını noindex yapar.
// Yol/kesinti yazısı yalnızca "yolServisi: true" işaretli kurumlardan (ABB, EGO, ASKİ, Başkentgaz, Başkent EDAŞ, KGM)
// ve yalnızca kelime başında eşleşen bu ifadelerden beslenir (eski alt-dize eşleşmesi "Sunulmuştur"u "su" sanıyordu).
const YOL_IFADE = /(?:^|[^a-z0-9])(yol calismas|yol yapim|yol bakim|asfalt|trafige kapa|trafik duzenleme|trafik akisi|alternatif guzergah|guzergah degis|sefer|metro|ankaray|teleferik|otobus hatt|kavsak|kopru|alt gecit|ust gecit|buzlanma|tuzlama|kar kureme|kar mesaisi|su kesinti|planli kesinti|elektrik kesinti|enerji kesinti|dogal ?gaz kesinti|gaz kesinti|kesinti|ariza|sebeke|boru hatt|isale hatt)/;
const sadeMetin = (t) => String(t || '').toLocaleLowerCase('tr-TR').replace(/ı/g, 'i').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ç/g, 'c').replace(/[âà]/g, 'a').replace(/î/g, 'i').replace(/û/g, 'u');
const yolIlgili = (t) => YOL_IFADE.test(sadeMetin(t));
const servisVarMi = (dir, anahtar) => fs.readdirSync(path.join(dir, 'icerik')).some((f) => f.startsWith(bugunTR()) && f.includes(anahtar));
const tarihUzun = (d = new Date()) => new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long', timeZone: 'Europe/Istanbul' }).format(d);

function servisYaz(dir, S, { anahtar, baslik, spot, kategori, etiketler, govde, noindex }) {
  const B = S.gunlukServis || {};
  const slug = `${L.slugify(S.ilce)}-${anahtar}-${bugunTR()}`;
  const hedef = path.join(dir, 'icerik', `${bugunTR()}-${slug}.md`);
  fs.writeFileSync(hedef, `---
baslik: ${temiz(baslik)}
spot: ${temiz(spot).slice(0, 158)}
tarih: ${yayinZamani(S, anahtar)}
kategori: ${kategori || B.kategori || 'gundem'}
yazar: ${B.yazar || (S.yapayZeka && S.yapayZeka.yazar) || S.yazarlar[0].id}
gorselAlt: ${temiz(baslik)}
etiketler: ${etiketler.join(', ')}
slug: ${slug}
tur: servis
${noindex ? 'robots: noindex\n' : ''}---
${govde.trim()}
`);
  return { kaynak: anahtar, dosya: path.relative(KOK, hedef), slug };
}

async function servisHava(dir, S) {
  const hava = await K.havaDurumu(S);
  if (!hava || !hava.length) throw new Error('hava verisi yok');
  const [b, ...sonra] = hava;
  const gun = (g) => new Intl.DateTimeFormat('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Istanbul' }).format(new Date(`${g.tarih}T12:00:00+03:00`));
  const uyari = [];
  if (b.enDusuk <= 0) uyari.push('Gece ve sabah saatlerinde sıcaklık sıfırın altına düşebilir; buzlanma ve don riskine karşı sürücülerin ve yayaların dikkatli olması önerilir.');
  if ((b.yagis ?? 0) >= 60) uyari.push('Yağış ihtimali yüksek; dışarı çıkarken şemsiye almanız ve trafikte takip mesafesini artırmanız önerilir.');
  if (b.ruzgar >= 40) uyari.push('Rüzgâr zaman zaman kuvvetli esebilir; çatı, tabela ve ağaç devrilmelerine karşı dikkatli olun.');
  if (b.enYuksek >= 32) uyari.push('Sıcaklık yüksek; öğle saatlerinde doğrudan güneşten kaçınmanız ve bol su içmeniz önerilir.');
  const govde = `${S.ilce}'de bugün (${tarihUzun()}) hava ${b.durum}. Gün içinde en düşük sıcaklık ${b.enDusuk}, en yüksek sıcaklık ${b.enYuksek} derece olarak bekleniyor. Yağış ihtimali yüzde ${b.yagis ?? 0}, rüzgârın en yüksek hızı saatte ${b.ruzgar} kilometre.

${uyari.length ? `## Dikkat edilmesi gerekenler\n\n${uyari.map((u) => `- ${u}`).join('\n')}\n\n` : ''}## Önümüzdeki günler

${sonra.map((g) => `- **${gun(g)}:** ${g.durum}, ${g.enDusuk} / ${g.enYuksek} °C, yağış ihtimali %${g.yagis ?? 0}`).join('\n')}

*Veri: Open-Meteo sayısal hava tahmini (${S.ilce} merkez koordinatları). Resmî meteorolojik uyarılar için [Meteoroloji Genel Müdürlüğü](https://www.mgm.gov.tr/) duyurularını takip edin.*`;
  return ({ anahtar: 'hava-durumu', kategori: 'yasam',
    baslik: `${S.ilce} hava durumu ${tarihUzun()}: ${b.enDusuk}/${b.enYuksek} °C, ${b.durum}`,
    spot: `${S.ilce}'de bugün hava ${b.durum}; sıcaklık ${b.enDusuk} ile ${b.enYuksek} derece arasında, yağış ihtimali yüzde ${b.yagis ?? 0}.`,
    etiketler: [`${S.ilce} hava durumu`, 'Ankara hava durumu'], govde });
}

async function servisEczane(dir, S) {
  const ecz = S.servis && S.servis.eczane;
  if (!ecz) throw new Error('eczane kaynağı tanımlı değil');
  let liste = null;
  try { liste = await K.nobetciEczaneler(S); } catch (e) { console.log(`  ⚠ nöbetçi eczane listesi alınamadı: ${e.message}`); }
  const var_ = liste && liste.liste.length;
  if (!var_) throw new Error('nöbetçi eczane listesi alınamadı, yazı atlandı');
  const govde = var_
    ? `${S.ilce}'de ${tarihUzun()} günü nöbet tutan eczaneler aşağıda yer alıyor. Nöbet saatleri genellikle akşam 19.00'da başlar ve ertesi sabah 08.30'a kadar sürer.

## Nöbetçi eczane listesi

${liste.liste.map((x) => `- ${x}`).join('\n')}

## Gitmeden önce

- Eczaneyi telefonla arayıp açık olduğunu teyit etmeniz önerilir.
- Acil sağlık durumlarında **112**'yi arayın.

*Kaynak: [${liste.kaynak}](${liste.url}).*`
    : `${S.ilce}'de ${tarihUzun()} günü nöbetçi eczane listesine şu an kaynaktan ulaşılamadı. Güncel listeye [${ecz.ad}](${[].concat(ecz.url)[0]}) sayfasından veya e-Devlet'teki nöbetçi eczane sorgulama hizmetinden ulaşabilirsiniz. Acil sağlık durumlarında **112**'yi arayın.`;
  return ({ anahtar: 'nobetci-eczaneler', kategori: 'saglik', noindex: !var_,
    baslik: `${S.ilce} nöbetçi eczaneler (${tarihUzun()})`,
    spot: var_ ? `${S.ilce}'de bugün nöbet tutan ${liste.liste.length} eczanenin adı, adresi ve telefonu.` : `${S.ilce} nöbetçi eczane listesine nasıl ulaşılır?`,
    etiketler: [`${S.ilce} nöbetçi eczane`, 'Ankara nöbetçi eczane'], govde });
}

async function servisYol(dir, S) {
  const kelimeler = [S.ilce, ...(S.anahtarKelimeler || [])];
  const duyurular = [];
  for (const k of (S.kaynaklar || []).filter((x) => x.aktif !== false && (x.yolServisi === true || (x.yolServisi === undefined && /Büyükşehir|EGO|ASKİ|Başkentgaz|EDAŞ|Karayolları/.test(x.ad))))) {
    try {
      const { ogeler } = await K.kaynaktanOgeler(k);
      for (const o of ogeler.slice(0, 25)) {
        const t = `${o.baslik} ${o.ozet}`;
        if (!yolIlgili(t)) continue;
        if (!K.icerirMi(t, kelimeler)) continue; // her zaman ilçeyle ilgili olmalı
        if (!duyurular.some((d) => d.link === o.link)) duyurular.push({ ...o, kaynakAd: k.ad });
      }
    } catch (e) { /* kaynak o gün açılmadıysa diğerleriyle devam */ }
  }
  if (!duyurular.length) throw new Error('bugün ilçeyle ilgili yol/kesinti duyurusu yok, yazı atlandı');
  const govde = `${S.ilce} ve çevresinde ${tarihUzun()} itibarıyla kurumların yayımladığı yol, ulaşım ve altyapı kesintisi duyuruları bu sayfada derlenir.

## Güncel duyurular

${duyurular.length ? duyurular.slice(0, 10).map((d) => `- [${temiz(d.baslik)}](${d.link}) (${d.kaynakAd})`).join('\n') : `Bugün takip ettiğimiz kurumların sayfalarında ${S.ilce}'yi doğrudan ilgilendiren yeni bir yol çalışması, ulaşım değişikliği veya kesinti duyurusu yer almıyor.`}

## Arıza ve bilgi hatları

- Su arızası (ASKİ): **185**
- Elektrik arızası (Başkent EDAŞ): **186**
- Doğal gaz acil (Başkentgaz): **187**
- Ankara Büyükşehir Belediyesi Beyaz Masa: **153**
- Acil çağrı: **112**`;
  return ({ anahtar: 'yol-durumu', kategori: 'gundem',
    baslik: `${S.ilce} yol, ulaşım ve kesinti durumu (${tarihUzun()})`,
    spot: duyurular.length ? `${S.ilce}'de bugün ${duyurular.length} yol, ulaşım veya kesinti duyurusu var. Ayrıntılar ve arıza hatları bu sayfada.` : `${S.ilce}'de bugün yeni yol çalışması veya kesinti duyurusu yok. Arıza hatları ve kaynaklar bu sayfada.`,
    etiketler: [`${S.ilce} yol durumu`, `${S.ilce} su kesintisi`, 'Ankara trafik'], govde });
}

// Servis yazısı için yapay zekâ istemi: yalnızca verilen veriye dayanır.
function servisIstem(S, sp) {
  return `Sen ${S.name} adlı, Ankara ${S.ilce} odaklı yerel haber sitesinin editörüsün. Türkçe, sade ve okuyucuya faydalı yaz.

Aşağıdaki VERİLERE dayanarak bugünün "${sp.konu}" yazısını yaz.
- Veride olmayan hiçbir bilgi, rakam, isim, adres, telefon veya saat EKLEME. Eczane adı, adresi ve telefonu veride nasıl yazıyorsa aynen kullan.
- Bağlantı listesi döküp bırakma: her duyuruyu kendi cümlelerinle, ne olduğunu ve kimi etkilediğini anlatarak haber diliyle yaz; kaynağını ve bağlantısını cümlenin içinde ver.
- Veride konuyla ilgisiz görünen bir madde varsa (ör. ihale, atama, tören) onu YAZMA.
- En sona kaynak satırını markdown olarak koru.
- Okuyucuya ${S.ilce} özelinde pratik öneriler ver (veriyle tutarlı olsun). Kalıp cümlelerden kaçın; her gün farklı bir giriş cümlesi kur.
- 200-400 kelime, en az 2 adet "## " ara başlık.
- Başlık 50-90 karakter, "${S.ilce}" ve bugünün tarihini (${tarihUzun()}) içersin. Spot 120-155 karakter.

VERİLER:
${sp.govde}

YALNIZCA şu JSON'u döndür: {"baslik":"","spot":"","govde":"markdown"}`;
}

function bugunHaberSayisi(dir) {
  const gun = bugunTR();
  return fs.readdirSync(path.join(dir, 'icerik')).filter((f) => f.endsWith('.md') && f.startsWith(gun) && !kaldirilanlar().includes(`${path.basename(dir)}/${f.slice(11, -3)}`)).filter((f) => {
    const { data } = L.parseFrontMatter(fs.readFileSync(path.join(dir, 'icerik', f), 'utf8'));
    return data.taslak !== 'evet' && data.tur !== 'servis' && data.tur !== 'bulten';
  }).length;
}

async function indexNow(S, urller) {
  if (!S.indexNowKey || !urller.length) return;
  const host = new URL(S.url).host;
  const r = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host, key: S.indexNowKey, keyLocation: `${S.url}/${S.indexNowKey}.txt`, urlList: urller }),
  });
  console.log(`  IndexNow: ${r.status}`);
}

(async () => {
  let hata = false;
  for (const d of hedefler) {
    const dir = path.join(KOK, d);
    const S = JSON.parse(fs.readFileSync(path.join(dir, 'site.json'), 'utf8'));
    const ai = S.yapayZeka || {};
    const aiVar = !!process.env.ANTHROPIC_API_KEY && ai.aktif !== false;
    const yeniler = [];
    try {
      // 1) Bugünün verilerini topla (yapay zekâsız): hava, yol, eczane + 1 kaynak haber adayı
      const SV = S.gunlukServis || {};
      const servisler = [];
      if (SV.aktif) {
        for (const [anahtar, fn, konu] of [['hava-durumu', servisHava, 'hava durumu'], ['yol-durumu', servisYol, 'yol, ulaşım ve kesinti durumu'], ['nobetci-eczaneler', servisEczane, 'nöbetçi eczaneler']]) {
          if ((SV.kapali || []).includes(anahtar) || servisVarMi(dir, anahtar)) continue;
          try { servisler.push({ ...(await fn(dir, S)), anahtar, konu }); } catch (e) { console.log(`  ⚠ ${d}: ${anahtar} verisi alınamadı (${e.message})`); }
        }
      }
      const hedefSayi = S.gunlukHaber || 1;
      let mevcut = bugunHaberSayisi(dir);
      if (mevcut >= hedefSayi) console.log(`• ${d}: bugün için ${mevcut} haber zaten var.`);
      let adaylar = [];
      if (mevcut < hedefSayi && aiVar && (S.kaynaklar || []).length) {
        const kullanilan = new Set(sonYayinlar(dir, 300).map((x) => x.kaynakUrl).filter(Boolean));
        atlananlar(dir).forEach((u) => kullanilan.add(u));
        adaylar = await K.adaylariTopla(S, kullanilan, { enFazla: hedefSayi - mevcut, log: console.log });
      }
      // 2) Hepsini yapay zekâya tek seferde (batch) yazdır
      const istemler = [...servisler.map((sp) => servisIstem(S, sp)), ...adaylar.map((a) => kaynakIstem(S, a))];
      const yanitlar = aiVar && istemler.length ? await topluIste(istemler, ai) : istemler.map(() => new Error('ANTHROPIC_API_KEY yok'));
      servisler.forEach((sp, i) => {
        const y = yanitlar[i];
        const ok = y && !(y instanceof Error) && y.baslik && y.govde;
        if (!ok) console.log(`  ⚠ ${d}: ${sp.anahtar} yapay zekâ ile yazılamadı (${y && y.message}); veri sayfası yayımlanıyor.`);
        const r = servisYaz(dir, S, ok ? { ...sp, baslik: y.baslik, spot: y.spot || sp.spot, govde: y.govde } : sp);
        yeniler.push(r); console.log(`• ${d}: ${sp.anahtar} → ${r.dosya}`);
      });
      for (let j = 0; j < adaylar.length; j++) {
        const aday = adaylar[j], y = yanitlar[servisler.length + j];
        if (!y || y instanceof Error) { console.log(`  ⚠ ${d}: ${aday.link} için haber yazılamadı (${y && y.message})`); continue; }
        if (bosHaberMi(y)) { console.log(`  ⚠ ${d}: ${aday.link} atlandı, kaynakta haber yok (${temiz(y.neden || y.baslik).slice(0, 120)})`); atlananEkle(dir, aday.link); continue; }
        try { const r = await kaynakSonuc(dir, S, aday, y); yeniler.push(r); if (!r.taslak) mevcut++; console.log(`• ${d}: kaynaklı haber (${aday.kaynakAd}) → ${r.dosya}${r.taslak ? ' (taslak)' : ''}`); } catch (e) { console.log(`  ⚠ ${d}: ${aday.link} yazılamadı (${e.message})`); }
      }
      if (mevcut === 0) {
        const r = kuyruktanYayinla(dir, S);
        if (r) { yeniler.push(r); console.log(`• ${d}: kuyruk → ${r.dosya}`); }
        else if (aiVar && ai.rehber !== false) { const g = await rehberHaber(dir, S); yeniler.push(g); console.log(`• ${d}: yapay zekâ (rehber) → ${g.dosya}`); }
        else console.log(`• ${d}: ⚠ kaynakta yeni duyuru yok, kuyruk boş, ANTHROPIC_API_KEY tanımlı değil; bugün haber yok.`);
      }
      // 3) Görseli olmayan yazılara gerçek fotoğraf (kaynak fotoğrafı > lisanslı stok > havuz)
      try { await require('./gorsel').gorselTamamla(dir, S); } catch (e) { console.log(`  ⚠ görsel tamamlama: ${e.message}`); }
      const r = build(d);
      console.log(`  ✔ derlendi: ${r.haber} haber`);
      r.uyarilar.forEach((u) => console.log(`  ⚠ ${u}`));
      const yayinlanan = yeniler.filter((x) => !x.taslak && fs.existsSync(path.join(dir, 'dist', 'haber', x.slug)));
      if (PING && yayinlanan.length) await indexNow(S, [...yayinlanan.map((x) => `${S.url}/haber/${x.slug}/`), `${S.url}/`]);
    } catch (e) { hata = true; console.error(`  ✖ ${d}: ${e.message}`); }
  }
  process.exit(hata ? 1 : 0);
})();
