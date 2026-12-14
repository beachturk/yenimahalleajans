#!/usr/bin/env node
// Bağımlılıksız statik haber sitesi üreticisi.
// Kullanım: node _motor/build.js yenimahalleajans.com   |   node _motor/build.js --tum
'use strict';
const fs = require('fs');
const path = require('path');
const L = require('./lib');
const { esc, xmlEsc } = L;

const KOK = path.resolve(__dirname, '..');
const CSS = (fs.readFileSync(path.join(__dirname, 'style.css'), 'utf8') + fs.readFileSync(path.join(__dirname, 'duzen.css'), 'utf8')).replace(/\s*\n\s*/g, '').replace(/\/\*.*?\*\//g, '');
const NEWS_SAAT = 48; // Google News site haritası yalnızca son 2 günü içerir

function siteListesi() {
  return fs.readdirSync(KOK).filter((d) => fs.existsSync(path.join(KOK, d, 'site.json')));
}

function build(domain, simdi = new Date()) {
  const DIR = path.join(KOK, domain);
  const S = JSON.parse(fs.readFileSync(path.join(DIR, 'site.json'), 'utf8'));
  const OUT = path.join(DIR, 'dist');
  const uyarilar = [];
  fs.rmSync(OUT, { recursive: true, force: true });

  const U = (p) => S.url + p;
  const T = {
    duzen: 'portal', ust: 'klasik', manset: 'yan', kenar: 'sag', haber: 'klasik', alt: 'koyu', kart: 'duz', logo: 'kutu', bolum: 'cizgi', baslik: 'normal',
    renk2: '#1f2937', zemin: '#ffffff', kartZemin: '#f6f7f9', yazi: '#16181d', kose: '10px',
    fontBaslik: 'system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif', fontGovde: 'system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif',
    ...(S.tema || {}),
  };
  const ilceDe = S.ilceDe || `${S.ilce}'de`, ilceIn = S.ilceIn || `${S.ilce}'in`, adDe = S.adDe || `${S.name}'de`;
  const bodyClass = `d-${T.duzen} u-${T.ust} m-${T.manset} k-${T.kenar} h-${T.haber} a-${T.alt} c-${T.kart} l-${T.logo} b-${T.bolum} t-${T.baslik}`;
  const cssVars = `:root{--ana:${S.renk};--ana2:${T.renk2};--zemin:${T.zemin};--kart:${T.kartZemin};--yazi:${T.yazi};--r:${T.kose};--font:${T.fontGovde};--fb:${T.fontBaslik}}`;
  const kat = Object.fromEntries(S.kategoriler.map((k) => [k.slug, k]));
  const yazar = Object.fromEntries(S.yazarlar.map((y) => [y.id, y]));
  const statikVar = (p) => fs.existsSync(path.join(DIR, 'statik', p));
  const varsayilanGorsel = '/img/varsayilan.jpg';
  if (!statikVar(varsayilanGorsel)) uyarilar.push('statik/img/varsayilan.jpg yok: paylaşım görseli eksik kalır.');
  // Yayından kaldırılan haberler (_motor/kaldirilan.txt, satır başına "alanadi/slug"). Dosyası silinmez ki kaynak
  // bağlantısı "kullanıldı" sayılmaya devam etsin ve aynı boş sayfa tekrar habere çevrilmesin.
  const kaldirilanDosya = path.join(__dirname, 'kaldirilan.txt');
  const kaldirilan = new Set((fs.existsSync(kaldirilanDosya) ? fs.readFileSync(kaldirilanDosya, 'utf8') : '').split(/\r?\n/)
    .map((x) => x.trim()).filter((x) => x.startsWith(`${domain}/`)).map((x) => x.slice(domain.length + 1)));

  // ---------- İçerik ----------
  const haberler = [];
  for (const f of L.walk(path.join(DIR, 'icerik')).filter((f) => f.endsWith('.md'))) {
    const { data: d, body } = L.parseFrontMatter(fs.readFileSync(f, 'utf8'));
    const ad = path.basename(f, '.md');
    const tarih = L.parseDate(d.tarih);
    if (!d.baslik || !tarih) { uyarilar.push(`${ad}: baslik/tarih eksik, atlandı.`); continue; }
    if (d.taslak === 'evet') continue;
    if (tarih > simdi) continue; // ileri tarihli haber: zamanı gelince yayınlanır
    if (!kat[d.kategori]) uyarilar.push(`${ad}: bilinmeyen kategori "${d.kategori}".`);
    const md = L.markdown(body);
    const slug = d.slug || L.slugify(ad.replace(/^\d{4}-\d{2}-\d{2}-/, ''));
    if (kaldirilan.has(slug)) continue; // yayından kaldırıldı (_motor/kaldirilan.txt)
    let gorsel = d.gorsel && statikVar(d.gorsel) ? d.gorsel : varsayilanGorsel;
    if (gorsel === varsayilanGorsel && S.otomatikKapak !== false) {
      const kp = `/img/kapak/${slug}.svg`, kk = kat[d.kategori] || S.kategoriler[0];
      fs.mkdirSync(path.join(DIR, 'statik', 'img', 'kapak'), { recursive: true });
      fs.writeFileSync(path.join(DIR, 'statik', kp), require('./kapak').kapakSVG({ baslik: d.baslik, kategori: kk.ad, katSlug: kk.slug, site: S.name, ana: S.renk, tarih: tarih.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Istanbul' }) }));
      gorsel = kp;
    }
    if (d.gorsel && !statikVar(d.gorsel)) uyarilar.push(`${ad}: görsel bulunamadı (${d.gorsel}).`);
    const kucuk = gorsel.replace(/\.(jpe?g|png|webp)$/i, '-k.$1');
    const h = {
      ...d, slug, tarih, md,
      guncelleme: L.parseDate(d.guncelleme) || tarih,
      kategori: kat[d.kategori] || S.kategoriler[0],
      yazar: yazar[d.yazar] || S.yazarlar[0],
      spot: d.spot || md.text.slice(0, 155),
      gorsel, kucuk: statikVar(kucuk) ? kucuk : gorsel,
      gorselAlt: d.gorselAlt || d.baslik,
      etiketler: d.etiketler || [],
      url: `/haber/${slug}/`,
      kelime: md.text.split(/\s+/).length,
      // Tanıtım (sponsorlu) içerik: "tanitim: evet". Etiketlenir, dış bağlantılar rel="sponsored" olur, Google News haritasına girmez.
      tanitim: d.tanitim === 'evet',
    };
    if (h.tanitim) md.html = md.html.replace(/<a href="(https?:[^"]*)" rel="noopener"/g, '<a href="$1" rel="sponsored noopener"');
    if (h.baslik.length > 110) uyarilar.push(`${ad}: başlık 110 karakteri aşıyor (${h.baslik.length}).`);
    if (h.spot.length > 160) uyarilar.push(`${ad}: spot 160 karakterden uzun, arama sonucunda kesilebilir.`);
    if (h.kelime < 180) uyarilar.push(`${ad}: içerik kısa (${h.kelime} kelime). Zayıf içerik indekslemeyi zorlaştırır.`);
    haberler.push(h);
  }
  haberler.sort((a, b) => b.tarih - a.tarih);
  const slugSet = new Set();
  for (const h of haberler) { if (slugSet.has(h.slug)) uyarilar.push(`Yinelenen slug: ${h.slug}`); slugSet.add(h.slug); }
  // Günlük servis sayfaları (hava, yol, eczane): yalnızca güncelken vitrinde ve dizinde.
  // Eski servis sayfaları yayında kalır ama noindex olur, sitemap/listelerden çıkar (ince/yinelenen içerik önlemi).
  const SERVIS_GUN = S.servisIndeksGun || 2;
  const tumHaberler = [...haberler];
  for (const h of tumHaberler) {
    h.servis = h.tur === 'servis';
    h.noindex = h.robots === 'noindex' || (h.servis && simdi - h.tarih > SERVIS_GUN * 864e5);
  }
  const bugunServis = (h) => h.servis && simdi - h.tarih <= 864e5;
  const vitrin = tumHaberler.filter((h) => !h.servis || bugunServis(h)).sort((a, b) => b.tarih - a.tarih); // tarih sırası korunur (servis yazıları sona eklenmesin)
  haberler.splice(0, haberler.length, ...vitrin);

  // ---------- Yapı taşları ----------
  const org = {
    '@type': 'NewsMediaOrganization', '@id': U('/#organizasyon'), name: S.name, url: U('/'),
    logo: { '@type': 'ImageObject', url: U('/img/logo.png'), width: 512, height: 512 },
    foundingDate: String(S.kurulusYili), email: S.kunye.eposta, telephone: S.kunye.telefon || undefined,
    address: { '@type': 'PostalAddress', streetAddress: S.kunye.adres, addressLocality: S.ilce, addressRegion: S.il, addressCountry: 'TR' },
    areaServed: { '@type': 'AdministrativeArea', name: `${S.ilce}, ${S.il}` },
    publishingPrinciples: U('/yayin-ilkeleri/'), ethicsPolicy: U('/yayin-ilkeleri/'),
    correctionsPolicy: U('/duzeltme-ve-cevap-hakki/'), masthead: U('/kunye/'),
    actionableFeedbackPolicy: U('/iletisim/'), verificationFactCheckingPolicy: U('/yayin-ilkeleri/#dogrulama-sureci'),
    sameAs: Object.values(S.sosyal || {}).filter(Boolean),
    contactPoint: { '@type': 'ContactPoint', contactType: 'editoryal', email: S.kunye.haberEposta, availableLanguage: 'Turkish' },
  };
  const orgRef = { '@id': U('/#organizasyon') };
  const kirintiLD = (items) => ({
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it[0], item: U(it[1]) })),
  });
  const kirintiHTML = (items) => `<nav class="kirinti" aria-label="Sayfa yolu"><ol>${items.map((it, i) =>
    i === items.length - 1 ? `<li aria-current="page">${esc(it[0])}</li>` : `<li><a href="${it[1]}">${esc(it[0])}</a></li>`).join('')}</ol></nav>`;

  const img = (h, buyuk, oncelik) => {
    const srcset = h.kucuk !== h.gorsel ? ` srcset="${h.kucuk} 480w, ${h.gorsel} 1200w" sizes="${buyuk ? '(min-width:720px) 66vw, 100vw' : '(min-width:720px) 33vw, 116px'}"` : '';
    return `<img src="${buyuk ? h.gorsel : h.kucuk}"${srcset} alt="${esc(h.gorselAlt)}" width="1200" height="675"${oncelik ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async">`;
  };
  const kart = (h, { seviye = 3, buyuk = false, oncelik = false, spot = true, kaplama = false, gorselsiz = false } = {}) => {
    const meta = `<time class="meta" datetime="${L.isoTR(h.tarih)}">${L.trDate(h.tarih)}</time>`;
    const katEt = `<a class="kat-et" href="/kategori/${h.kategori.slug}/">${esc(h.kategori.ad)}</a>${h.tanitim ? '<span class="tanitim-et">Tanıtım</span>' : ''}`;
    const bas = `<h${seviye}><a href="${h.url}">${esc(h.baslik)}</a></h${seviye}>`;
    if (gorselsiz) return `<article class="kart metin">${katEt}${bas}${spot ? `<p>${esc(h.spot)}</p>` : ''}${meta}</article>`;
    const g = `<a class="g" href="${h.url}" tabindex="-1" aria-hidden="true">${img(h, buyuk, oncelik)}</a>`;
    if (kaplama) return `<article class="kart kaplama${buyuk ? ' buyuk' : ''}">${g}<div class="kaplama-ic">${katEt}${bas}${spot ? `<p>${esc(h.spot)}</p>` : ''}${meta}</div></article>`;
    return `<article class="kart${buyuk ? ' buyuk' : ''}">${g}<div class="kart-ic">${katEt}${bas}${spot ? `<p>${esc(h.spot)}</p>` : ''}${meta}</div></article>`;
  };

  const yanSutun = (haric) => {
    const son = haberler.filter((h) => h !== haric).slice(0, 5);
    const parca = [];
    if (son.length) parca.push(`<section class="yan-kutu"><h2 class="yan-bas">Son Haberler</h2><ol class="numarali">${son.map((h) => `<li><a href="${h.url}">${esc(h.baslik)}</a><time class="meta" datetime="${L.isoTR(h.tarih)}">${L.trDate(h.tarih)}</time></li>`).join('')}</ol></section>`);
    parca.push(`<section class="yan-kutu ihbar"><h2 class="yan-bas">Haber İhbar Hattı</h2><p>${esc(ilceDe)} gördüğünüz bir gelişmeyi bize bildirin. Kaynaklarımızın kimliğini gizli tutarız.</p><a href="mailto:${esc(S.kunye.haberEposta)}">${esc(S.kunye.haberEposta)}</a></section>`);
    parca.push(`<section class="yan-kutu"><h2 class="yan-bas">Kategoriler</h2><ul class="kat-liste">${S.kategoriler.map((k) => `<li><a href="/kategori/${k.slug}/">${esc(k.ad)}</a></li>`).join('')}</ul></section>`);
    return `<aside class="yan" aria-label="Kenar çubuğu">${parca.join('')}</aside>`;
  };

  const kurumsalLink = [['Hakkımızda', '/hakkimizda/'], ['Künye', '/kunye/'], ['Yayın İlkeleri', '/yayin-ilkeleri/'], ['Düzeltme ve Cevap Hakkı', '/duzeltme-ve-cevap-hakki/'], ['Gizlilik ve KVKK', '/gizlilik-politikasi/'], ['Çerez Politikası', '/cerez-politikasi/'], ['Kullanım Koşulları', '/kullanim-kosullari/'], ['İletişim', '/iletisim/']];
  if (haberler.some((h) => h.gorselLisans)) kurumsalLink.push(['Görsel Kaynakları', '/gorsel-kaynaklari/']);
  const DZ = require('./duzen')({ S, T, L, esc, img, haberler, simdi, ilceDe, kurumsalLink });

  const ga = S.analytics && S.analytics.ga4
    ? `<script async src="https://www.googletagmanager.com/gtag/js?id=${S.analytics.ga4}"></script><script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${S.analytics.ga4}');</script>` : '';

  function sayfa({ yol, baslik, aciklama, govde, ld = [], tur = 'website', gorsel, haber, aktif, robots, onceki, sonraki, tam }) {
    const tamBaslik = yol === '/' ? baslik : `${baslik} | ${S.name}`;
    const og = U(gorsel && !/\.svg$/i.test(gorsel) ? gorsel : varsayilanGorsel);
    const ldTum = { '@context': 'https://schema.org', '@graph': [org, ...ld] };
    const head = `<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(tamBaslik)}</title>
<meta name="description" content="${esc(aciklama)}">
<link rel="canonical" href="${U(yol)}">
<meta name="robots" content="${robots || 'index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1'}">
${onceki ? `<link rel="prev" href="${U(onceki)}">\n` : ''}${sonraki ? `<link rel="next" href="${U(sonraki)}">\n` : ''}<meta name="theme-color" content="${S.renk}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/img/logo.png">
<link rel="manifest" href="/site.webmanifest">
<link rel="alternate" type="application/rss+xml" title="${esc(S.name)} RSS" href="${U('/rss.xml')}">
<meta property="og:site_name" content="${esc(S.name)}">
<meta property="og:locale" content="tr_TR">
<meta property="og:type" content="${tur}">
<meta property="og:title" content="${esc(baslik)}">
<meta property="og:description" content="${esc(aciklama)}">
<meta property="og:url" content="${U(yol)}">
<meta property="og:image" content="${og}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="675">
<meta name="twitter:card" content="summary_large_image">
${S.sosyal && S.sosyal.x ? `<meta name="twitter:site" content="@${esc(S.sosyal.x.replace(/.*\//, ''))}">\n` : ''}${haber ? `<meta property="article:published_time" content="${L.isoTR(haber.tarih)}">
<meta property="article:modified_time" content="${L.isoTR(haber.guncelleme)}">
<meta property="article:section" content="${esc(haber.kategori.ad)}">
<meta property="article:author" content="${U(`/yazar/${haber.yazar.id}/`)}">
${haber.etiketler.map((t) => `<meta property="article:tag" content="${esc(t)}">`).join('\n')}
<link rel="preload" as="image" href="${haber.gorsel}" fetchpriority="high">
` : ''}<style>${cssVars}${CSS}</style>
<script type="application/ld+json">${JSON.stringify(ldTum).replace(/</g, '\\u003c')}</script>
${ga}</head>`;
    const body = `<body class="${bodyClass}">
<a class="atla" href="#icerik">İçeriğe geç</a>
${S.demo ? '<div class="demo-uyari" role="note">Bu bir demo sitedir. Yer alan haberler, kişiler, şirket ve künye bilgileri kurgusaldır.</div>' : ''}
${DZ.header(aktif)}
<main id="icerik"${tam ? '' : ' class="kap"'}>
${govde}
</main>
${DZ.footer()}
</body>
</html>`;
    L.write(path.join(OUT, yol, yol.endsWith('/') ? 'index.html' : ''), head + '\n' + body);
  }

  // ---------- Haber sayfaları ----------
  for (const h of tumHaberler) {
    const yolK = [['Ana Sayfa', '/'], [h.kategori.ad, `/kategori/${h.kategori.slug}/`], [h.baslik, h.url]];
    const ilgili = haberler.filter((x) => x !== h && x.kategori === h.kategori).concat(haberler.filter((x) => x !== h && x.kategori !== h.kategori)).slice(0, 3);
    const paylasUrl = encodeURIComponent(U(h.url)), paylasT = encodeURIComponent(h.baslik);
    const basBlok = `<header class="haber-bas">
<a class="kat-et" href="/kategori/${h.kategori.slug}/">${esc(h.kategori.ad)}</a>${h.tanitim ? '<span class="tanitim-et">Tanıtım</span>' : ''}
<h1>${esc(h.baslik)}</h1>
<p class="spot">${esc(h.spot)}</p>
<div class="kunye-satir">
<span><a href="/yazar/${h.yazar.id}/" rel="author">${esc(h.yazar.ad)}</a></span>
<span>Yayınlanma: <time datetime="${L.isoTR(h.tarih)}">${L.trDate(h.tarih)}</time></span>
${+h.guncelleme !== +h.tarih ? `<span>Güncelleme: <time datetime="${L.isoTR(h.guncelleme)}">${L.trDate(h.guncelleme)}</time></span>` : ''}
<span>${Math.max(1, Math.round(h.kelime / 200))} dk okuma</span>
</div>
</header>`;
    const kaynakHTML = h.gorselKaynakUrl ? `<a href="${esc(h.gorselKaynakUrl)}" rel="nofollow noopener" target="_blank">${esc(h.gorselKaynak)}</a>` : esc(h.gorselKaynak || '');
    const lisansHTML = h.gorselLisans ? `, ${h.gorselLisansUrl ? `<a href="${esc(h.gorselLisansUrl)}" rel="license nofollow noopener" target="_blank">${esc(h.gorselLisans)}</a>` : esc(h.gorselLisans)}` : '';
    const altyazi = h.gorselKaynak ? `<figcaption>${esc(h.gorselAlt)} · Fotoğraf: ${kaynakHTML}${lisansHTML}</figcaption>` : '';
    const gorselBlok = `<figure class="haber-gorsel">${img(h, true, true)}${altyazi}</figure>`;
    let ust = '', icBas = basBlok, icGorsel = gorselBlok;
    if (T.haber === 'kapak') { ust = `<div class="kapak"><figure class="haber-gorsel">${img(h, true, true)}</figure><div class="kapak-ic">${basBlok}</div></div>`; icBas = ''; icGorsel = altyazi ? `<p class="not">${altyazi.replace(/<\/?figcaption>/g, '')}</p>` : ''; }
    if (T.haber === 'genis-gorsel') { ust = `<div class="genis">${gorselBlok}</div>`; icGorsel = ''; }
    const govde = `${kirintiHTML(yolK)}${ust}<div class="duzen haber-duzen"><div>
<article class="haber">
${icBas}
${icGorsel}
${h.md.headings.length >= 3 ? `<details class="icindekiler"><summary>Haberin başlıkları</summary><ol>${h.md.headings.map((x) => `<li><a href="#${x.id}">${esc(x.text)}</a></li>`).join('')}</ol></details>` : ''}
${h.tanitim ? '<p class="tanitim-not"><strong>Tanıtım:</strong> Bu içerik, adı geçen firmanın tanıtımı amacıyla yayımlanmıştır.</p>' : ''}
<div class="govde">${h.md.html}</div>
${h.etiketler.length ? `<ul class="etiketler" aria-label="Etiketler">${h.etiketler.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
<div class="paylas" aria-label="Paylaş">
<a href="https://wa.me/?text=${paylasT}%20${paylasUrl}" rel="noopener nofollow" target="_blank">WhatsApp</a>
<a href="https://x.com/intent/post?url=${paylasUrl}&amp;text=${paylasT}" rel="noopener nofollow" target="_blank">X</a>
<a href="https://www.facebook.com/sharer/sharer.php?u=${paylasUrl}" rel="noopener nofollow" target="_blank">Facebook</a>
<a href="https://t.me/share/url?url=${paylasUrl}&amp;text=${paylasT}" rel="noopener nofollow" target="_blank">Telegram</a>
</div>
<div class="yazar-kutu"><span class="avatar" aria-hidden="true">${esc(h.yazar.ad.split(' ').map((p) => p[0]).slice(0, 2).join(''))}</span>
<div><a href="/yazar/${h.yazar.id}/"><strong>${esc(h.yazar.ad)}</strong></a> · ${esc(h.yazar.unvan)}<p>${esc(h.yazar.bio)}</p></div></div>
<p class="not">Bu haberde bir hata mı fark ettiniz? <a href="/duzeltme-ve-cevap-hakki/">Düzeltme talebi</a> gönderebilirsiniz.</p>
</article>
${ilgili.length ? `<section class="bolum"><div class="bolum-bas"><h2>İlgili Haberler</h2></div><div class="izgara">${ilgili.map((x) => kart(x)).join('')}</div></section>` : ''}
</div>${yanSutun(h)}</div>`;
    const ld = [
      {
        '@type': h.tanitim ? 'Article' : 'NewsArticle', '@id': U(h.url + '#haber'),
        mainEntityOfPage: { '@type': 'WebPage', '@id': U(h.url) },
        headline: h.baslik.slice(0, 110), description: h.spot,
        image: [...(/\.svg$/i.test(h.gorsel) ? [{ '@type': 'ImageObject', url: U(varsayilanGorsel), width: 1200, height: 675 }] : []), { '@type': 'ImageObject', url: U(h.gorsel), width: 1200, height: 675, caption: h.gorselAlt, ...(h.gorselLisansUrl ? { license: h.gorselLisansUrl, acquireLicensePage: h.gorselKaynakUrl, creditText: h.gorselKaynak, creator: { '@type': 'Person', name: h.gorselYazar || h.gorselKaynak } } : {}) }],
        datePublished: L.isoTR(h.tarih), dateModified: L.isoTR(h.guncelleme),
        author: [h.yazar.kurum ? { '@type': 'Organization', name: h.yazar.ad, url: U(`/yazar/${h.yazar.id}/`) } : { '@type': 'Person', name: h.yazar.ad, url: U(`/yazar/${h.yazar.id}/`), jobTitle: h.yazar.unvan }],
        publisher: orgRef, articleSection: h.kategori.ad, keywords: h.etiketler.join(', '),
        inLanguage: 'tr-TR', wordCount: h.kelime, isAccessibleForFree: true,
        contentLocation: { '@type': 'Place', name: `${h.konum || S.ilce}, ${S.il}` },
      },
      kirintiLD(yolK),
    ];
    sayfa({ yol: h.url, baslik: h.seoBaslik || h.baslik, aciklama: h.spot, govde, ld, tur: 'article', gorsel: h.gorsel, haber: h, aktif: h.kategori.slug, robots: h.noindex ? 'noindex,follow' : undefined });
  }

  // ---------- Listeleme sayfaları (kategori, arşiv, yazar) ----------
  const N = S.sayfaBasinaHaber || 20;
  function listele({ taban, liste, h1, aciklama, yolK, aktif, ekLD = [], ust = '' }) {
    const toplam = Math.max(1, Math.ceil(liste.length / N));
    for (let p = 1; p <= toplam; p++) {
      const yol = p === 1 ? taban : `${taban}sayfa/${p}/`;
      const parca = liste.slice((p - 1) * N, p * N);
      const onceki = p > 1 ? (p === 2 ? taban : `${taban}sayfa/${p - 1}/`) : null;
      const sonraki = p < toplam ? `${taban}sayfa/${p + 1}/` : null;
      const govde = `<div class="duzen"><div>${kirintiHTML(yolK)}
<h1 class="sayfa-bas">${esc(h1)}${p > 1 ? ` <small>(Sayfa ${p})</small>` : ''}</h1>
<p class="sayfa-aciklama">${esc(aciklama)}</p>${ust}
${parca.length ? `<div class="izgara">${parca.map((x, i) => kart(x, { seviye: 2, oncelik: i === 0 && p === 1 })).join('')}</div>` : '<p>Bu bölümde henüz haber yayımlanmadı.</p>'}
${toplam > 1 ? `<nav class="sayfalama" aria-label="Sayfalar">${onceki ? `<a href="${onceki}" rel="prev">← Önceki</a>` : ''}<span>${p} / ${toplam}</span>${sonraki ? `<a href="${sonraki}" rel="next">Sonraki →</a>` : ''}</nav>` : ''}
</div>${yanSutun()}</div>`;
      const ld = [{ '@type': 'CollectionPage', '@id': U(yol), url: U(yol), name: h1, description: aciklama, isPartOf: { '@id': U('/#site') },
        mainEntity: { '@type': 'ItemList', itemListElement: parca.map((x, i) => ({ '@type': 'ListItem', position: i + 1, url: U(x.url) })) } },
      kirintiLD(yolK), ...ekLD];
      sayfa({ yol, baslik: p > 1 ? `${h1} - Sayfa ${p}` : h1, aciklama, govde, ld, aktif, onceki, sonraki,
        robots: parca.length ? undefined : 'noindex,follow' });
    }
  }
  for (const k of S.kategoriler) {
    const yol = `/kategori/${k.slug}/`;
    listele({ taban: yol, liste: haberler.filter((h) => h.kategori === k), h1: `${S.ilce} ${k.ad} Haberleri`,
      aciklama: k.aciklama || `${S.ilce} ve Ankara'dan en güncel ${k.ad.toLocaleLowerCase('tr-TR')} haberleri ${adDe}.`,
      yolK: [['Ana Sayfa', '/'], [k.ad, yol]], aktif: k.slug });
  }
  listele({ taban: '/arsiv/', liste: haberler, h1: `${S.name} Haber Arşivi`, aciklama: `${adDe} yayımlanan tüm haberler, en yeniden eskiye.`, yolK: [['Ana Sayfa', '/'], ['Arşiv', '/arsiv/']] });
  for (const y of S.yazarlar) {
    const yol = `/yazar/${y.id}/`;
    const person = { '@type': 'Person', '@id': U(yol + '#kisi'), name: y.ad, jobTitle: y.unvan, description: y.bio, url: U(yol), worksFor: orgRef, sameAs: y.sosyal || [] };
    listele({ taban: yol, liste: haberler.filter((h) => h.yazar === y), h1: y.ad, aciklama: `${y.unvan}, ${S.name}. ${y.bio}`.slice(0, 160),
      yolK: [['Ana Sayfa', '/'], ['Yazarlar', '/kunye/'], [y.ad, yol]],
      ust: `<div class="yazar-kutu"><span class="avatar" aria-hidden="true">${esc(y.ad.split(' ').map((p) => p[0]).slice(0, 2).join(''))}</span><div><strong>${esc(y.unvan)}</strong><p>${esc(y.bio)}</p><p>İletişim: <a href="mailto:${esc(S.kunye.haberEposta)}">${esc(S.kunye.haberEposta)}</a></p></div></div><h2>Yazarın haberleri</h2>`,
      ekLD: [{ '@type': 'ProfilePage', url: U(yol), mainEntity: { '@id': U(yol + '#kisi') } }, person] });
  }

  // ---------- Ana sayfa ----------
  {
    const [m] = haberler;
    let govde = `<h1 class="sr-only">${esc(S.ilce)} Haberleri: Son Dakika ${esc(S.ilce)} ve Ankara Gündemi | ${esc(S.name)}</h1>`;
    if (!m) {
      govde += `<section class="bolum"><h2>Çok yakında yayındayız</h2><p>${esc(S.name)}, ${esc(ilceIn)} yerel haber kaynağı olarak yakında yayına başlıyor.</p></section>`;
    } else {
      govde += DZ.anasayfa();
    }
    const ld = [
      { '@type': 'WebSite', '@id': U('/#site'), url: U('/'), name: S.name, alternateName: S.domain, description: S.aciklama, inLanguage: 'tr-TR', publisher: orgRef },
      { '@type': 'WebPage', '@id': U('/'), url: U('/'), name: `${S.name} - ${S.slogan}`, isPartOf: { '@id': U('/#site') }, about: orgRef,
        primaryImageOfPage: m ? U(m.gorsel) : undefined },
    ];
    sayfa({ yol: '/', baslik: `${S.ilce} Haberleri - Son Dakika ${S.ilce} Haber | ${S.name}`, aciklama: S.aciklama, govde, ld, aktif: 'ana', gorsel: m && m.gorsel, tam: true });
  }

  // ---------- Kurumsal sayfalar ----------
  const degiskenler = { ...S, ilceDe, ilceIn, adDe, ...Object.fromEntries(Object.entries(S.kunye).map(([k, v]) => ['kunye.' + k, v])), yil: simdi.getFullYear() };
  const yerlestir = (s) => s.replace(/\{\{([\w.]+)\}\}/g, (_, k) => (degiskenler[k] ?? `{{${k}}}`));
  const kurumsalDir = path.join(__dirname, 'kurumsal');
  for (const f of fs.readdirSync(kurumsalDir).filter((f) => f.endsWith('.md'))) {
    const ozel = path.join(DIR, 'kurumsal', f);
    const { data, body } = L.parseFrontMatter(yerlestir(fs.readFileSync(fs.existsSync(ozel) ? ozel : path.join(kurumsalDir, f), 'utf8')));
    const slug = path.basename(f, '.md');
    const yol = `/${slug}/`;
    let ek = '';
    if (slug === 'kunye') {
      const satir = (a, b) => `<tr><th scope="row">${esc(a)}</th><td>${b}</td></tr>`;
      const K = S.kunye;
      ek = `<table class="kunye-tablo"><tbody>${[
        ['Yayın adı', esc(S.name)], ['Alan adı', esc(S.domain)], ['İmtiyaz sahibi', esc(K.imtiyazSahibi)], ['Ticaret unvanı', esc(K.ticaretUnvani)],
        ['MERSİS no', esc(K.mersis)], ['Sorumlu yazı işleri müdürü', esc(K.sorumluMudur)], ['Adres', esc(K.adres)], ['Telefon', esc(K.telefon)],
        ['E-posta', `<a href="mailto:${esc(K.eposta)}">${esc(K.eposta)}</a>`], ['Haber ihbar', `<a href="mailto:${esc(K.haberEposta)}">${esc(K.haberEposta)}</a>`],
        ['Reklam', `<a href="mailto:${esc(K.reklamEposta)}">${esc(K.reklamEposta)}</a>`], ['KVKK başvuru', `<a href="mailto:${esc(K.kvkkEposta)}">${esc(K.kvkkEposta)}</a>`],
        ['Vergi dairesi / no', `${esc(K.vergiDairesi || '')} / ${esc(K.vergiNo || '')}`], ['Yer sağlayıcı', esc(K.yerSaglayici)]].filter(([, b]) => b && b.replace(/<[^>]+>/g, '').replace(/[\s/]/g, '')).map(([a, b]) => satir(a, b)).join('')}</tbody></table>
<h2>Editoryal kadro</h2><ul>${S.yazarlar.map((y) => `<li><a href="/yazar/${y.id}/">${esc(y.ad)}</a>, ${esc(y.unvan)}</li>`).join('')}</ul>`;
    }
    const yolK = [['Ana Sayfa', '/'], [data.baslik, yol]];
    const govde = `${kirintiHTML(yolK)}<article class="duz govde"><h1 class="sayfa-bas">${esc(data.baslik)}</h1>${L.markdown(body).html}${ek}
<p class="not">Son güncelleme: <time datetime="${L.isoTR(simdi).slice(0, 10)}">${L.trDay(simdi)}</time></p></article>`;
    const tip = { hakkimizda: 'AboutPage', iletisim: 'ContactPage' }[slug] || 'WebPage';
    sayfa({ yol, baslik: data.baslik, aciklama: data.aciklama, govde, ld: [{ '@type': tip, '@id': U(yol), url: U(yol), name: data.baslik, about: orgRef }, kirintiLD(yolK)] });
  }

  // ---------- Görsel kaynakları (lisanslı fotoğraf kullanan siteler için) ----------
  const lisansli = [...haberler].filter((h) => h.gorselLisans);
  if (lisansli.length) {
    const yol = '/gorsel-kaynaklari/';
    const yolK = [['Ana Sayfa', '/'], ['Görsel Kaynakları', yol]];
    const satirlar = lisansli.map((h) => `<tr><td><a href="${h.url}">${esc(h.baslik)}</a></td><td>${h.gorselKaynakUrl ? `<a href="${esc(h.gorselKaynakUrl)}" rel="nofollow noopener">${esc(h.gorselKaynak)}</a>` : esc(h.gorselKaynak)}</td><td>${h.gorselLisansUrl ? `<a href="${esc(h.gorselLisansUrl)}" rel="license nofollow noopener">${esc(h.gorselLisans)}</a>` : esc(h.gorselLisans)}</td></tr>`).join('');
    const govde = `${kirintiHTML(yolK)}<article class="duz govde"><h1 class="sayfa-bas">Görsel Kaynakları</h1>
<p>Sitemizdeki haber fotoğraflarının bir bölümü, serbest lisanslarla paylaşılan <a href="https://commons.wikimedia.org/" rel="nofollow noopener">Wikimedia Commons</a> arşivinden alınmıştır. Her fotoğrafın sahibi ve lisansı aşağıda ve haber sayfasındaki fotoğraf altyazısında belirtilir. Fotoğraflar küçültülerek ve kırpılarak kullanılmıştır; içerikleri değiştirilmemiştir. Haberle birebir ilişkili olmayan fotoğraflar temsilîdir.</p>
<div class="tablo-sar"><table class="kunye-tablo"><thead><tr><th scope="col">Haber</th><th scope="col">Fotoğraf / Sahibi</th><th scope="col">Lisans</th></tr></thead><tbody>${satirlar}</tbody></table></div>
<p class="not">Bir fotoğrafın hak sahibiyseniz ve kullanımla ilgili talebiniz varsa <a href="mailto:${esc(S.kunye.eposta)}">${esc(S.kunye.eposta)}</a> adresine yazabilirsiniz.</p></article>`;
    sayfa({ yol, baslik: 'Görsel Kaynakları', aciklama: `${S.name} sitesinde kullanılan fotoğrafların sahipleri ve lisansları.`, govde, ld: [{ '@type': 'WebPage', '@id': U(yol), url: U(yol), name: 'Görsel Kaynakları', about: orgRef }, kirintiLD(yolK)] });
  }

  // 404
  sayfa({ yol: '/404.html', baslik: 'Sayfa bulunamadı', aciklama: 'Aradığınız sayfa bulunamadı.', robots: 'noindex,follow',
    govde: `<h1 class="sayfa-bas">Sayfa bulunamadı</h1><p class="sayfa-aciklama">Aradığınız haber kaldırılmış ya da adresi değişmiş olabilir.</p>${haberler.length ? `<div class="izgara">${haberler.slice(0, 6).map((x) => kart(x, { seviye: 2 })).join('')}</div>` : ''}` });

  // Kaldırılan haberler: FTP yüklemesi sunucudaki eski dosyayı silmediği için yerine noindex + ana sayfaya yönlendiren sayfa yazılır.
  for (const sl of kaldirilan) {
    if (!/^[a-z0-9-]+$/.test(sl) || fs.existsSync(path.join(OUT, 'haber', sl))) continue;
    fs.mkdirSync(path.join(OUT, 'haber', sl), { recursive: true });
    fs.writeFileSync(path.join(OUT, 'haber', sl, 'index.html'), `<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="robots" content="noindex,follow"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Haber yayından kaldırıldı | ${esc(S.name)}</title><link rel="canonical" href="${S.url}/"><meta http-equiv="refresh" content="0; url=/"></head><body><p>Bu haber yayından kaldırıldı. <a href="/">${esc(S.name)} ana sayfasına dönün</a>.</p></body></html>`);
  }

  // ---------- Statik dosyalar ----------
  for (const f of L.walk(path.join(DIR, 'statik'))) {
    const hedef = path.join(OUT, path.relative(path.join(DIR, 'statik'), f));
    fs.mkdirSync(path.dirname(hedef), { recursive: true });
    fs.copyFileSync(f, hedef);
  }
  L.write(path.join(OUT, 'favicon.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${S.renk}"/><text x="32" y="42" font-family="Arial,sans-serif" font-size="26" font-weight="700" fill="#fff" text-anchor="middle">${esc(S.kisaAd)}</text></svg>`);
  L.write(path.join(OUT, 'site.webmanifest'), JSON.stringify({ name: S.name, short_name: S.name, lang: 'tr', start_url: '/', display: 'standalone', theme_color: S.renk, background_color: '#ffffff', icons: [{ src: '/img/logo.png', sizes: '512x512', type: 'image/png' }, { src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml' }] }, null, 1));
  if (S.indexNowKey) L.write(path.join(OUT, `${S.indexNowKey}.txt`), S.indexNowKey);
  // Cloudflare Pages / Netlify başlıkları: HTML kısa, görseller uzun önbellek
  L.write(path.join(OUT, '_headers'), `/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  Cache-Control: public, max-age=300, must-revalidate\n/img/*\n  Cache-Control: public, max-age=31536000, immutable\n/*.xml\n  Cache-Control: public, max-age=600\n`);

  // ---------- robots.txt ----------
  L.write(path.join(OUT, 'robots.txt'), `# ${S.name}
# Tüm arama motorları ve yapay zekâ tarayıcıları (GPTBot, ClaudeBot, PerplexityBot vb.) serbest.
User-agent: *
Allow: /

Sitemap: ${U('/sitemap.xml')}
Sitemap: ${U('/sitemap-news.xml')}
`);

  // ---------- Site haritaları ----------
  const sonGuncelleme = haberler[0] ? L.isoTR(haberler[0].guncelleme) : L.isoTR(simdi);
  const urlset = (ekNs, icerik) => `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"${ekNs}>\n${icerik}</urlset>\n`;
  const urlE = (loc, lastmod, ek = '') => `<url><loc>${xmlEsc(loc)}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}${ek}</url>\n`;
  L.write(path.join(OUT, 'sitemap-haberler.xml'), urlset(' xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"',
    haberler.filter((h) => !h.noindex).map((h) => urlE(U(h.url), L.isoTR(h.guncelleme), `<image:image><image:loc>${xmlEsc(U(h.gorsel))}</image:loc></image:image>`)).join('')));
  const sabit = ['/', '/arsiv/', ...S.kategoriler.map((k) => `/kategori/${k.slug}/`), ...S.yazarlar.map((y) => `/yazar/${y.id}/`)];
  const kurumsal = fs.readdirSync(kurumsalDir).filter((f) => f.endsWith('.md')).map((f) => `/${path.basename(f, '.md')}/`);
  if (haberler.some((h) => h.gorselLisans)) kurumsal.push('/gorsel-kaynaklari/');
  L.write(path.join(OUT, 'sitemap-sayfalar.xml'), urlset('', sabit.map((p) => urlE(U(p), sonGuncelleme)).join('') + kurumsal.map((p) => urlE(U(p))).join('')));
  const yeni = haberler.filter((h) => !h.servis && !h.tanitim && simdi - h.tarih <= NEWS_SAAT * 3600 * 1000).slice(0, 1000);
  L.write(path.join(OUT, 'sitemap-news.xml'), urlset(' xmlns:news="http://www.google.com/schemas/sitemap-news/0.9"',
    yeni.map((h) => urlE(U(h.url), null, `<news:news><news:publication><news:name>${xmlEsc(S.name)}</news:name><news:language>tr</news:language></news:publication><news:publication_date>${L.isoTR(h.tarih)}</news:publication_date><news:title>${xmlEsc(h.baslik)}</news:title></news:news>`)).join('')));
  L.write(path.join(OUT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${['sitemap-news.xml', 'sitemap-haberler.xml', 'sitemap-sayfalar.xml'].map((s) => `<sitemap><loc>${U('/' + s)}</loc><lastmod>${sonGuncelleme}</lastmod></sitemap>`).join('\n')}\n</sitemapindex>\n`);

  // ---------- RSS ----------
  const rfc = (d) => d.toUTCString().replace('GMT', '+0000');
  L.write(path.join(OUT, 'rss.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/" xmlns:dc="http://purl.org/dc/elements/1.1/">
<channel>
<title>${xmlEsc(S.name)}</title>
<link>${U('/')}</link>
<description>${xmlEsc(S.aciklama)}</description>
<language>tr-TR</language>
<lastBuildDate>${rfc(simdi)}</lastBuildDate>
<atom:link href="${U('/rss.xml')}" rel="self" type="application/rss+xml"/>
<image><url>${U('/img/logo.png')}</url><title>${xmlEsc(S.name)}</title><link>${U('/')}</link></image>
${haberler.slice(0, 50).map((h) => `<item>
<title>${xmlEsc(h.baslik)}</title>
<link>${U(h.url)}</link>
<guid isPermaLink="true">${U(h.url)}</guid>
<pubDate>${rfc(h.tarih)}</pubDate>
<dc:creator>${xmlEsc(h.yazar.ad)}</dc:creator>
<category>${xmlEsc(h.kategori.ad)}</category>
<description>${xmlEsc(h.spot)}</description>
<media:content url="${xmlEsc(U(h.gorsel))}" medium="image" width="1200" height="675"/>
</item>`).join('\n')}
</channel>
</rss>
`);

  // ---------- llms.txt (yapay zekâ arama motorları için özet) ----------
  L.write(path.join(OUT, 'llms.txt'), `# ${S.name}

> ${S.aciklama}

${S.name}, ${S.il} ${S.ilce} ilçesine odaklanan yerel bir haber sitesidir. Haberler editoryal ekip tarafından doğrulanır, yayın ve güncelleme tarihleriyle birlikte yayımlanır. Alıntılarda kaynak olarak "${S.name}" adı ve haberin bağlantısı belirtilmelidir.

## Kurumsal

- [Hakkımızda](${U('/hakkimizda/')}): Yayın amacı ve kapsamı
- [Künye](${U('/kunye/')}): Sorumlu kişiler ve iletişim bilgileri
- [Yayın İlkeleri](${U('/yayin-ilkeleri/')}): Doğrulama, tarafsızlık ve yapay zekâ kullanımı
- [Düzeltme ve Cevap Hakkı](${U('/duzeltme-ve-cevap-hakki/')})
- [İletişim](${U('/iletisim/')})

## Kategoriler

${S.kategoriler.map((k) => `- [${S.ilce} ${k.ad}](${U(`/kategori/${k.slug}/`)})`).join('\n')}

## Son haberler

${haberler.slice(0, 30).map((h) => `- [${h.baslik}](${U(h.url)}) (${L.isoTR(h.tarih).slice(0, 10)}): ${h.spot}`).join('\n') || '- Henüz haber yayımlanmadı.'}

## Makine tarafından okunabilir kaynaklar

- [RSS](${U('/rss.xml')})
- [Site haritası](${U('/sitemap.xml')})
- [Tam metin özeti](${U('/llms-full.txt')})
`);
  L.write(path.join(OUT, 'llms-full.txt'), `# ${S.name} - son haberlerin tam metni\n\n` + haberler.slice(0, 20).map((h) =>
    `## ${h.baslik}\n\nURL: ${U(h.url)}\nYayın: ${L.isoTR(h.tarih)} | Güncelleme: ${L.isoTR(h.guncelleme)} | Kategori: ${h.kategori.ad} | Yazar: ${h.yazar.ad}\n\n${h.spot}\n\n${h.md.text}\n`).join('\n---\n\n'));

  return { domain, haber: tumHaberler.length, newsSitemap: yeni.length, uyarilar };
}

if (require.main === module) {
  const arg = process.argv[2];
  if (!arg) { console.error('Kullanım: node _motor/build.js <alanadi> | --tum'); process.exit(1); }
  const hedefler = arg === '--tum' ? siteListesi() : [arg];
  for (const d of hedefler) {
    const r = build(d);
    console.log(`✔ ${r.domain}: ${r.haber} haber, news-sitemap'te ${r.newsSitemap} haber → ${d}/dist`);
    r.uyarilar.forEach((u) => console.log(`  ⚠ ${u}`));
  }
}
module.exports = { build, siteListesi };
