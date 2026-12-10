'use strict';
// Sitelere özel düzen sistemleri: üst bilgi (header), alt bilgi (footer) ve ana sayfa.
// Her site, site.json > tema.duzen ile bu düzenlerden birini seçer:
//   portal | sondakika | gazete | modern | dergi | yogun | topluluk | sanayi
// Düzenler aynı yapı taşlarını farklı kurgularla birleştirir; ayrıca CSS'te
// (duzen.css) her düzen kendi "d-<ad>" sınıfıyla bambaşka görünür.

module.exports = function duzenler(C) {
  const { S, T, L, esc, img, haberler, simdi, ilceDe, kurumsalLink } = C;
  const kategoriler = S.kategoriler;
  const saat = (h) => L.isoTR(h.tarih).slice(11, 16);
  const zaman = (h) => `<time class="z" datetime="${L.isoTR(h.tarih)}">${L.trDate(h.tarih)}</time>`;
  const katEt = (h, cls = 'ke') => `<a class="${cls}" href="/kategori/${h.kategori.slug}/">${esc(h.kategori.ad)}</a>`;
  const bas = (h, n = 3) => `<h${n} class="hb"><a href="${h.url}">${esc(h.baslik)}</a></h${n}>`;
  const gorsel = (h, buyuk, oncelik, cls = 'g') => `<a class="${cls}" href="${h.url}" tabindex="-1" aria-hidden="true">${img(h, buyuk, oncelik)}</a>`;
  const bas2 = (ad) => ad.split(' ').map((p) => p[0]).slice(0, 2).join('');

  // ---- Kart çeşitleri ----
  const K = {
    // görsel üstte, metin altta
    dikey: (h, { n = 3, spot = false, kat = true, z = true, buyuk = false, oncelik = false, cls = '' } = {}) =>
      `<article class="k k-dikey ${cls}">${gorsel(h, buyuk, oncelik)}<div class="ki">${kat ? katEt(h) : ''}${bas(h, n)}${spot ? `<p>${esc(h.spot)}</p>` : ''}${z ? zaman(h) : ''}</div></article>`,
    // başlık görselin üstünde
    kaplama: (h, { n = 3, spot = false, buyuk = false, oncelik = false, cls = '' } = {}) =>
      `<article class="k k-kap ${cls}">${gorsel(h, buyuk, oncelik)}<div class="ki">${katEt(h)}${bas(h, n)}${spot ? `<p>${esc(h.spot)}</p>` : ''}${zaman(h)}</div></article>`,
    // görsel solda, metin sağda
    yatay: (h, { n = 3, spot = false, z = true, kat = true, cls = '' } = {}) =>
      `<article class="k k-yatay ${cls}">${gorsel(h)}<div class="ki">${kat ? katEt(h) : ''}${bas(h, n)}${spot ? `<p>${esc(h.spot)}</p>` : ''}${z ? zaman(h) : ''}</div></article>`,
    // yalnızca metin
    metin: (h, { n = 3, spot = false, kat = false, cls = '' } = {}) =>
      `<article class="k k-metin ${cls}">${kat ? katEt(h) : ''}${bas(h, n)}${spot ? `<p>${esc(h.spot)}</p>` : ''}${zaman(h)}</article>`,
    // saatli satır (dakika dakika)
    saatli: (h) => `<li><time datetime="${L.isoTR(h.tarih)}">${saat(h)}</time><a href="${h.url}">${esc(h.baslik)}</a></li>`,
  };

  // ---- Seçiciler ----
  const kullanilan = new Set();
  const al = (n, f = () => true) => { const l = haberler.filter((h) => !kullanilan.has(h) && f(h)).slice(0, n); l.forEach((h) => kullanilan.add(h)); return l; };
  // Kategori bloklarında önce kullanılmamış, yetmezse kullanılmış haberler
  const katAl = (slug, n) => {
    const tum = haberler.filter((h) => h.kategori.slug === slug);
    const l = tum.filter((h) => !kullanilan.has(h)).concat(tum.filter((h) => kullanilan.has(h))).slice(0, n);
    l.forEach((h) => kullanilan.add(h)); return l;
  };
  const katAd = (slug) => (kategoriler.find((k) => k.slug === slug) || {}).ad || slug;
  const blokBas = (baslik, link, ek = '') => `<div class="bb"><h2>${esc(baslik)}</h2>${ek}${link ? `<a class="bb-tum" href="${link}">Tümü</a>` : ''}</div>`;

  // ---- Ortak bileşenler ----
  const menu = (aktif) => [['Ana Sayfa', '/', 'ana'], ...kategoriler.map((k) => [k.ad, `/kategori/${k.slug}/`, k.slug])]
    .map(([a, hr, k]) => `<li><a href="${hr}"${aktif === k ? ' aria-current="page"' : ''}>${esc(a)}</a></li>`).join('');
  const [ad1, ...adK] = S.name.split(' ');
  const logo = (cls = '') => `<a class="logo ${cls}" href="/" aria-label="${esc(S.name)} ana sayfa"><span class="lg-k" aria-hidden="true">${esc(S.kisaAd)}</span><span class="lg-ad"><b>${esc(ad1)}</b><em>${esc(adK.join(' '))}</em></span></a>`;
  const tarihUzun = `<time datetime="${L.isoTR(simdi).slice(0, 10)}">${L.trDay(simdi)}</time>`;
  const ticker = (etiket = 'Son Dakika', n = 8, saatli = false) => {
    const l = haberler.slice(0, n);
    if (!l.length) return '';
    const parca = (gizli) => l.map((h) => `<a href="${h.url}"${gizli ? ' tabindex="-1"' : ''}>${saatli ? `<time>${saat(h)}</time>` : ''}${esc(h.baslik)}</a>`).join('');
    return `<div class="ticker" role="region" aria-label="${esc(etiket)}"><b>${esc(etiket)}</b><div class="tk"><div class="tk-ic">${parca(false)}<span aria-hidden="true">${parca(true)}</span></div></div></div>`;
  };
  const sosyal = () => Object.entries(S.sosyal || {}).filter(([, v]) => v).map(([k, v]) => `<a href="${esc(v)}" rel="me noopener">${esc(k)}</a>`).join('');
  const kurumsal = () => kurumsalLink.map(([a, hr]) => `<li><a href="${hr}">${a}</a></li>`).join('');
  const katListe = () => kategoriler.map((k) => `<li><a href="/kategori/${k.slug}/">${esc(k.ad)}</a></li>`).join('');
  const telif = `© ${simdi.getFullYear()} ${esc(S.name)} · ${esc(S.kunye.ticaretUnvani)}. Tüm hakları saklıdır. İçerikler kaynak gösterilerek ve bağlantı verilerek alıntılanabilir.`;
  const ihbar = (cls = '') => `<section class="ihbar ${cls}"><h2>Haber İhbar Hattı</h2><p>${esc(ilceDe)} gördüğünüz bir gelişmeyi bize bildirin. Kaynaklarımızın kimliğini gizli tutarız.</p><a class="btn" href="mailto:${esc(S.kunye.haberEposta)}">${esc(S.kunye.haberEposta)}</a></section>`;
  const numarali = (baslik, l) => l.length ? `<section class="numarali"><h2>${esc(baslik)}</h2><ol>${l.map((h) => `<li><a href="${h.url}">${esc(h.baslik)}</a>${zaman(h)}</li>`).join('')}</ol></section>` : '';
  const yazarlar = (baslik = 'Yazarlarımız') => `<section class="yazarlar kap">${blokBas(baslik, '/kunye/')}<div class="yz-ic">${S.yazarlar.map((y) => {
    const son = haberler.find((h) => h.yazar === y);
    return `<a class="yz" href="/yazar/${y.id}/"><span class="av" aria-hidden="true">${esc(bas2(y.ad))}</span><span><b>${esc(y.ad)}</b><small>${esc(y.unvan)}</small>${son ? `<em>${esc(son.baslik)}</em>` : ''}</span></a>`;
  }).join('')}</div></section>`;
  const slider = (l, { tip = 'numara', oncelik = true } = {}) => {
    if (!l.length) return '';
    const slaytlar = l.map((h, i) => `<article class="sl${i === 0 ? ' on' : ''}">${gorsel(h, true, oncelik && i === 0)}<div class="sl-ic">${katEt(h)}${bas(h, 2)}</div></article>`).join('');
    const nav = tip === 'kucuk'
      ? `<div class="sl-nav sl-kucuk">${l.map((h, i) => `<button type="button" class="${i === 0 ? 'on' : ''}" aria-label="${i + 1}. manşet">${img(h, false, false)}</button>`).join('')}</div>`
      : `<div class="sl-nav sl-no">${l.map((h, i) => `<button type="button" class="${i === 0 ? 'on' : ''}" aria-label="${i + 1}. manşet">${i + 1}</button>`).join('')}</div>`;
    return `<div class="slider" data-slider aria-roledescription="carousel" aria-label="Manşet">${slaytlar}${nav}</div>`;
  };
  const sliderJS = `<script>document.querySelectorAll('[data-slider]').forEach(function(s){var sl=s.querySelectorAll('.sl'),b=s.querySelectorAll('.sl-nav button'),i=0,t;function go(n){sl[i].classList.remove('on');b[i].classList.remove('on');i=(n+sl.length)%sl.length;sl[i].classList.add('on');b[i].classList.add('on')}b.forEach(function(x,k){x.addEventListener('mouseenter',function(){go(k)});x.addEventListener('click',function(){go(k)})});function oto(){clearInterval(t);if(!matchMedia('(prefers-reduced-motion: reduce)').matches)t=setInterval(function(){go(i+1)},5500)}s.addEventListener('mouseenter',function(){clearInterval(t)});s.addEventListener('mouseleave',oto);oto()})</script>`;
  const galeri = (baslik, l) => l.length >= 3 ? `<section class="galeri"><div class="kap">${blokBas(baslik, '/arsiv/')}<div class="gl-ic">${l.map((h) => K.kaplama(h)).join('')}</div></div></section>` : '';

  // Kategori blok çeşitleri
  const B = {
    // 1 büyük + yanında liste
    buyukListe: (slug, n = 5) => { const l = katAl(slug, n); if (l.length < 2) return ''; const [a, ...r] = l;
      return `<section class="blk blk-bl">${blokBas(katAd(slug), `/kategori/${slug}/`)}<div class="bl-ic">${K.dikey(a, { n: 3, spot: true, buyuk: true })}<div class="bl-l">${r.map((h) => K.yatay(h, { kat: false })).join('')}</div></div></section>`; },
    // kutu: renkli başlık, 1 görsel + bağlantılar
    kutu: (slug, n = 4) => { const l = katAl(slug, n); if (!l.length) return ''; const [a, ...r] = l;
      return `<section class="blk blk-kutu">${blokBas(katAd(slug), `/kategori/${slug}/`)}${K.kaplama(a)}<ul>${r.map((h) => `<li><a href="${h.url}">${esc(h.baslik)}</a></li>`).join('')}</ul></section>`; },
    // 4'lü ızgara
    dortlu: (slug, n = 4) => { const l = katAl(slug, n); if (l.length < 2) return '';
      return `<section class="blk blk-4">${blokBas(katAd(slug), `/kategori/${slug}/`)}<div class="g4">${l.map((h) => K.dikey(h)).join('')}</div></section>`; },
    // gazete sütunu: başlık + 1 görselli + metin başlıklar
    sutun: (slug, n = 4) => { const l = katAl(slug, n); if (!l.length) return ''; const [a, ...r] = l;
      return `<section class="blk blk-sutun"><h2><a href="/kategori/${slug}/">${esc(katAd(slug))}</a></h2>${K.dikey(a, { kat: false, spot: true })}${r.map((h) => K.metin(h)).join('')}</section>`; },
    // 1 kaplama büyük + 2 küçük
    ucBolum: (slug) => { const l = katAl(slug, 3); if (l.length < 3) return '';
      return `<section class="blk blk-3">${blokBas(katAd(slug), `/kategori/${slug}/`)}<div class="u3">${K.kaplama(l[0], { buyuk: true, n: 3 })}<div>${l.slice(1).map((h) => K.kaplama(h)).join('')}</div></div></section>`; },
    // yatay kaydırmalı satır
    serit: (slug, n = 6) => { const l = katAl(slug, n); if (l.length < 2) return '';
      return `<section class="blk blk-serit">${blokBas(katAd(slug), `/kategori/${slug}/`)}<div class="sr">${l.map((h) => K.dikey(h, { kat: false })).join('')}</div></section>`; },
  };
  const katSira = ['gundem', 'yerel-yonetim', 'ekonomi', 'egitim', 'saglik', 'spor', 'kultur-sanat', 'yasam'].filter((s) => kategoriler.some((k) => k.slug === s));

  // =================== DÜZENLER ===================
  const D = {};

  // 1) PORTAL — numaralı slider, sürmanşet, kırmızı menü bandı, son dakika şeridi
  D.portal = {
    header: (aktif) => `<header class="hd">
<div class="hd-ust"><div class="kap"><span>${esc(S.ilce)}, ${esc(S.il)} · ${tarihUzun}</span><nav aria-label="Kurumsal"><a href="/kunye/">Künye</a><a href="/iletisim/">İletişim</a><a href="/iletisim/#reklam">Reklam</a><a href="/rss.xml">RSS</a></nav></div></div>
<div class="kap hd-orta">${logo()}<p class="hd-slogan">${esc(S.slogan)}</p><a class="hd-btn" href="mailto:${esc(S.kunye.haberEposta)}">Haber Gönder</a></div>
<nav class="hd-menu" aria-label="Ana menü"><ul class="kap">${menu(aktif)}</ul></nav>
<div class="kap">${ticker('Son Dakika')}</div>
</header>`,
    anasayfa: () => {
      const sl = al(5), sur = al(2), one = al(4);
      const sol = `${B.buyukListe('gundem')}${B.buyukListe('yerel-yonetim')}${B.buyukListe('ekonomi')}`;
      const yanK = `<aside class="yan">${numarali('Son Haberler', haberler.slice(0, 6))}${ihbar()}</aside>`;
      // Az haber varken boş sütun kalmasın: yan kısım manşetin yanına, liste yoksa ızgara hiç basılmaz.
      return `<div class="kap">
<section class="p-manset">${slider(sl)}${sur.length ? `<div class="p-sur">${sur.map((h) => K.kaplama(h, { n: 2 })).join('')}</div>` : yanK}</section>
${one.length ? `<section class="p-one g4">${one.map((h) => K.dikey(h, { kat: true })).join('')}</section>` : ''}
${sur.length ? (sol.trim() ? `<div class="izg-yan"><div>${sol}</div>${yanK}</div>` : `<div class="g3">${yanK}</div>`) : ''}
</div>
${galeri(`Fotoğraflarla ${S.ilce}`, al(6))}
<div class="kap"><div class="g3">${B.kutu('egitim')}${B.kutu('saglik')}${B.kutu('spor')}</div>
<div class="g3">${B.kutu('kultur-sanat')}${B.kutu('yasam')}${B.kutu('gundem')}</div></div>
${yazarlar('Yazarlar')}${sliderJS}`;
    },
    footer: () => `<footer class="ft"><div class="kap">
<div class="ft-ust">${logo('ters')}<p>${esc(S.aciklama)}</p><div class="ft-sos">${sosyal()}<a href="/rss.xml">RSS</a></div></div>
<div class="ft-izg"><section><h2>Haberler</h2><ul>${katListe()}</ul></section><section><h2>Kurumsal</h2><ul>${kurumsal()}</ul></section>
<section><h2>İletişim</h2><ul><li>${esc(S.kunye.adres)}</li><li>${esc(S.kunye.telefon)}</li><li><a href="mailto:${esc(S.kunye.eposta)}">${esc(S.kunye.eposta)}</a></li><li><a href="mailto:${esc(S.kunye.reklamEposta || S.kunye.eposta)}">Reklam: ${esc(S.kunye.reklamEposta || S.kunye.eposta)}</a></li></ul></section>
<section><h2>Keşfet</h2><ul><li><a href="/arsiv/">Haber Arşivi</a></li><li><a href="/sitemap.xml">Site Haritası</a></li><li><a href="/rss.xml">RSS Akışı</a></li><li><a href="/llms.txt">llms.txt</a></li></ul></section></div>
</div><div class="ft-alt"><div class="kap">${telif}</div></div></footer>`,
  };

  // 2) SON DAKİKA — siyah-turuncu, dev başlıklı hero, dakika dakika akış
  D.sondakika = {
    header: (aktif) => `<header class="hd">
<div class="kap hd-ic">${logo()}<nav class="hd-menu" aria-label="Ana menü"><ul>${menu(aktif)}</ul></nav><span class="canli"><i></i>CANLI</span></div>
${ticker('Son Dakika', 10, true)}
</header>`,
    anasayfa: () => {
      const [m] = al(1), akis = haberler.slice(1, 9), flas = al(4);
      return `<div class="kap">
<section class="sd-ust">${m ? `<article class="sd-hero">${gorsel(m, true, true)}<div class="ki">${katEt(m)}<h2 class="hb"><a href="${m.url}">${esc(m.baslik)}</a></h2><p>${esc(m.spot)}</p>${zaman(m)}</div></article>` : ''}
<section class="sd-akis"><h2><i></i>Dakika Dakika</h2><ol>${akis.map(K.saatli).join('')}</ol><a class="tum" href="/arsiv/">Tüm akış</a></section></section>
${flas.length ? `<section class="sd-flas">${flas.map((h) => `<article class="k"><span class="sa">${saat(h)}</span>${gorsel(h)}${katEt(h)}${bas(h)}</article>`).join('')}</section>` : ''}
<div class="izg-yan"><div><section class="blk">${blokBas('Gündemin Öne Çıkanları', '/arsiv/')}${al(6).map((h) => K.yatay(h, { spot: true })).join('')}</section></div>
<aside class="yan">${ihbar('sd-ihbar')}${numarali('Editörün Seçimi', al(5))}</aside></div>
<div class="g2">${B.ucBolum('yerel-yonetim')}${B.ucBolum('ekonomi')}${B.ucBolum('spor')}${B.ucBolum('yasam')}</div>
</div>`;
    },
    footer: () => `<footer class="ft"><div class="ft-cta"><div class="kap"><b>Haberin mi var?</b><span>Fotoğraf, video ya da bilgiyi gönder, ekibimiz doğrulasın.</span><a class="btn" href="mailto:${esc(S.kunye.haberEposta)}">${esc(S.kunye.haberEposta)}</a></div></div>
<div class="kap ft-izg"><section>${logo('ters')}<p>${esc(S.aciklama)}</p></section><section><h2>Kategoriler</h2><ul>${katListe()}</ul></section><section><h2>Kurumsal</h2><ul>${kurumsal()}</ul></section><section><h2>Takip Et</h2><div class="ft-sos">${sosyal()}<a href="/rss.xml">RSS</a></div></section></div>
<div class="kap ft-alt">${telif}</div></footer>`,
  };

  // 3) GAZETE — klasik gazete künyesi, üç sütun, köşe yazısı alanı
  D.gazete = {
    header: (aktif) => `<header class="hd">
<div class="kap hd-ust"><span>${tarihUzun}</span><span>${esc(S.il)} · Yerel Gazete · Kuruluş ${esc(S.kurulusYili)}</span><span><a href="/kunye/">Künye</a> · <a href="/rss.xml">RSS</a></span></div>
<div class="kap hd-kunye"><a class="logo" href="/" aria-label="${esc(S.name)} ana sayfa"><b>${esc(ad1)}</b> <em>${esc(adK.join(' '))}</em></a><p>${esc(S.slogan)}</p></div>
<nav class="hd-menu" aria-label="Ana menü"><ul class="kap">${menu(aktif)}</ul></nav>
</header>`,
    anasayfa: () => {
      const [m] = al(1), kisa = al(6), kulis = al(4);
      return `<div class="kap">
<section class="gz-ust">
<div class="gz-kisa"><h2>Kısa Kısa</h2>${kisa.map((h) => K.metin(h, { kat: true })).join('')}</div>
${m ? `<article class="gz-mans">${gorsel(m, true, true)}${katEt(m)}<h2 class="hb"><a href="${m.url}">${esc(m.baslik)}</a></h2><p class="sp">${esc(m.spot)}</p><p class="imza">${esc(m.yazar.ad)} · ${zaman(m)}</p></article>` : ''}
<div class="gz-kulis"><h2>Kulis</h2>${kulis.map((h) => K.yatay(h, { kat: false })).join('')}</div>
</section>
<section class="gz-bant">${blokBas('Başkentten', '/arsiv/')}<div class="g4">${al(4).map((h) => K.dikey(h, { spot: true })).join('')}</div></section>
<section class="gz-gorus"><h2>Görüş</h2><div class="g3">${S.yazarlar.map((y) => { const h = haberler.find((x) => x.yazar === y); return `<a class="gr" href="/yazar/${y.id}/"><span class="av">${esc(bas2(y.ad))}</span><b>${esc(y.ad)}</b><small>${esc(y.unvan)}</small>${h ? `<q>${esc(h.baslik)}</q>` : ''}</a>`; }).join('')}</div></section>
<div class="gz-sutunlar">${katSira.slice(1, 5).map((s) => B.sutun(s)).join('')}</div>
<div class="gz-sutunlar">${katSira.slice(5).concat(['gundem']).map((s) => B.sutun(s)).join('')}</div>
</div>`;
    },
    footer: () => `<footer class="ft"><div class="kap"><p class="ft-logo"><b>${esc(ad1)}</b> <em>${esc(adK.join(' '))}</em></p><p class="ft-slogan">${esc(S.aciklama)}</p>
<div class="ft-izg"><section><h2>Bölümler</h2><ul>${katListe()}</ul></section><section><h2>Gazete</h2><ul>${kurumsal()}</ul></section><section><h2>Yazışma Adresi</h2><p>${esc(S.kunye.ticaretUnvani)}<br>${esc(S.kunye.adres)}<br>${esc(S.kunye.telefon)}<br><a href="mailto:${esc(S.kunye.eposta)}">${esc(S.kunye.eposta)}</a></p></section></div>
<p class="ft-alt">${telif}</p></div></footer>`,
  };

  // 4) MODERN — açık gri zemin, bento manşet, yatay kaydırmalı kategori şeritleri
  D.modern = {
    header: (aktif) => `<header class="hd"><div class="kap hd-ic">${logo()}<nav class="hd-menu" aria-label="Ana menü"><ul>${menu(aktif)}</ul></nav><a class="hd-btn" href="mailto:${esc(S.kunye.haberEposta)}">Haber Gönder</a></div></header>
<div class="kap md-gundem"><b>Gündem</b>${haberler.slice(0, 4).map((h) => `<a href="${h.url}">${esc(h.baslik)}</a>`).join('')}</div>`,
    anasayfa: () => {
      const bn = al(5);
      return `<div class="kap">
${bn.length ? `<section class="md-bento">${bn.map((h, i) => K.kaplama(h, { n: i ? 3 : 2, buyuk: !i, oncelik: !i, spot: !i })).join('')}</section>` : ''}
<section class="blk">${blokBas('Son Haberler', '/arsiv/')}<div class="g4 kartlar">${al(4).map((h) => K.dikey(h, { spot: true })).join('')}</div></section>
<section class="md-secim"><h2>Editörün Seçimi</h2><ol>${al(4).map((h) => `<li><a href="${h.url}">${esc(h.baslik)}</a></li>`).join('')}</ol></section>
${katSira.slice(0, 4).map((s) => B.serit(s)).join('')}
<div class="g2">${katSira.slice(4).map((s) => B.buyukListe(s, 4)).join('')}</div>
</div>`;
    },
    footer: () => `<footer class="ft"><div class="kap ft-izg"><section>${logo()}<p>${esc(S.aciklama)}</p><div class="ft-sos">${sosyal()}</div></section>
<section><h2>Kategoriler</h2><ul>${katListe()}</ul></section><section><h2>Kurumsal</h2><ul>${kurumsal()}</ul></section>
<section class="ft-rss"><h2>Haberleri kaçırmayın</h2><p>RSS akışımıza abone olun, ${esc(S.ilce)} gündemi okuyucunuza gelsin.</p><a class="btn" href="/rss.xml">RSS'e abone ol</a></section></div>
<div class="kap ft-alt">${telif}</div></footer>`,
  };

  // 5) DERGİ — ortalanmış zarif logo, tam genişlik kapak, zikzak öne çıkanlar
  D.dergi = {
    header: (aktif) => `<header class="hd"><div class="kap hd-ic"><span class="hd-tarih">${tarihUzun}</span>${logo()}<a class="hd-btn" href="/arsiv/">Arşiv</a></div><nav class="hd-menu" aria-label="Ana menü"><ul class="kap">${menu(aktif)}</ul></nav></header>`,
    anasayfa: () => {
      const [m] = al(1), hafta = al(3), zz = al(4);
      return `${m ? `<section class="dg-kapak">${gorsel(m, true, true)}<div class="ki">${katEt(m)}<h2 class="hb"><a href="${m.url}">${esc(m.baslik)}</a></h2><p>${esc(m.spot)}</p></div></section>` : ''}
<div class="kap">
${hafta.length ? `<section class="dg-hafta">${blokBas('Bu Hafta', '/arsiv/')}<div class="g3">${hafta.map((h) => K.dikey(h, { spot: true })).join('')}</div></section>` : ''}
${zz.map((h, i) => `<article class="dg-zz${i % 2 ? ' ters' : ''}">${gorsel(h)}<div class="ki">${katEt(h)}<h2 class="hb"><a href="${h.url}">${esc(h.baslik)}</a></h2><p>${esc(h.spot)}</p><a class="devam" href="${h.url}">Devamını oku</a></div></article>`).join('')}
<section class="dg-notlar">${blokBas('Kısa Notlar', '/arsiv/')}<div class="g2">${al(6).map((h) => K.metin(h, { kat: true, spot: true })).join('')}</div></section>
${B.dortlu('yasam')}${B.dortlu('kultur-sanat')}
</div>`;
    },
    footer: () => `<footer class="ft"><svg class="dalga" viewBox="0 0 1440 60" preserveAspectRatio="none" aria-hidden="true"><path d="M0 30 C240 60 480 0 720 30 C960 60 1200 0 1440 30 V60 H0Z"/></svg><div class="ft-ic"><div class="kap">${logo('ters')}<p class="ft-slogan">${esc(S.slogan)}</p>
<ul class="ft-kat">${katListe()}</ul><ul class="ft-kur">${kurumsal()}</ul><div class="ft-sos">${sosyal()}<a href="/rss.xml">RSS</a></div><p class="ft-alt">${telif}</p></div></div></footer>`,
  };

  // 6) YOĞUN — üç sütunlu portal manşeti, küçük resimli slider, kutu kategoriler
  D.yogun = {
    header: (aktif) => `<header class="hd"><div class="hd-bant"><div class="kap hd-ic">${logo('ters')}<div class="hd-bilgi"><span>${esc(S.ilce)}, ${esc(S.il)}</span>${tarihUzun}</div></div></div>
<nav class="hd-menu" aria-label="Ana menü"><ul class="kap">${menu(aktif)}</ul></nav>
<div class="kap yg-etiket"><b>Gündemdekiler:</b>${[...new Set(haberler.flatMap((h) => h.etiketler))].slice(0, 7).map((t) => `<span>#${esc(t.replace(/\s+/g, ''))}</span>`).join('')}</div></header>`,
    anasayfa: () => {
      const sl = al(6), sur = al(3);
      return `<div class="kap">
<section class="yg-ust"><section class="yg-son"><h2>Son Dakika</h2><ol>${haberler.slice(0, 9).map(K.saatli).join('')}</ol></section>
<div class="yg-orta">${slider(sl, { tip: 'kucuk' })}<div class="g2">${al(2).map((h) => K.yatay(h, { spot: true })).join('')}</div></div><div class="yg-sur">${sur.map((h) => K.dikey(h, { kat: true })).join('')}</div></section>
<div class="g3">${katSira.slice(0, 6).map((s) => B.kutu(s, 5)).join('')}</div>
</div>${galeri('Foto Haber', al(6))}<div class="kap"><div class="g2">${B.buyukListe('kultur-sanat', 4)}${B.buyukListe('yasam', 4)}</div></div>${yazarlar('Köşe Yazarları')}${sliderJS}`;
    },
    footer: () => `<footer class="ft"><div class="kap ft-izg"><section>${logo('ters')}<p>${esc(S.aciklama)}</p></section><section><h2>Gündem</h2><ul>${katListe()}</ul></section><section><h2>Kurumsal</h2><ul>${kurumsal()}</ul></section>
<section><h2>Bize Ulaşın</h2><ul><li>${esc(S.kunye.telefon)}</li><li><a href="mailto:${esc(S.kunye.eposta)}">${esc(S.kunye.eposta)}</a></li><li><a href="mailto:${esc(S.kunye.haberEposta)}">${esc(S.kunye.haberEposta)}</a></li></ul><div class="ft-sos">${sosyal()}<a href="/rss.xml">RSS</a></div></section></div>
<div class="ft-alt"><div class="kap">${telif}</div></div></footer>`,
  };

  // 7) TOPLULUK — ortalanmış logo, hap menü, sol kenar çubuğu ve akış listesi
  D.topluluk = {
    header: (aktif) => `<header class="hd"><div class="kap hd-ic">${logo()}<p>${esc(S.slogan)}</p></div><nav class="hd-menu" aria-label="Ana menü"><ul class="kap">${menu(aktif)}</ul></nav>
${haberler[0] ? `<div class="tp-duyuru"><div class="kap"><b>Duyuru</b><a href="${haberler[0].url}">${esc(haberler[0].baslik)}</a></div></div>` : ''}</header>`,
    anasayfa: () => {
      const [m] = al(1), ikinci = al(2);
      const sayilar = kategoriler.map((k) => [k, haberler.filter((h) => h.kategori === k).length]);
      return `<div class="kap tp-izg"><aside class="yan">
<section class="tp-kutu"><h2>Mahalle Rehberi</h2><ul class="tp-kat">${sayilar.map(([k, n]) => `<li><a href="/kategori/${k.slug}/">${esc(k.ad)}<span>${n}</span></a></li>`).join('')}</ul></section>
${ihbar('tp-kutu')}${numarali('Çok Konuşulanlar', haberler.slice(3, 8))}</aside>
<div>${m ? `<article class="tp-mans">${gorsel(m, true, true)}<div class="ki">${katEt(m)}<h2 class="hb"><a href="${m.url}">${esc(m.baslik)}</a></h2><p>${esc(m.spot)}</p><p class="imza"><span class="av">${esc(bas2(m.yazar.ad))}</span>${esc(m.yazar.ad)} · ${zaman(m)}</p></div></article>` : ''}
${ikinci.length ? `<div class="g2">${ikinci.map((h) => K.dikey(h, { spot: true })).join('')}</div>` : ''}
<section class="tp-akis">${blokBas('Mahalleden Haberler', '/arsiv/')}${al(10).map((h) => `<article class="k k-yatay">${gorsel(h)}<div class="ki">${katEt(h)}${bas(h)}<p>${esc(h.spot)}</p><p class="imza"><span class="av">${esc(bas2(h.yazar.ad))}</span>${esc(h.yazar.ad)} · ${zaman(h)}</p></div></article>`).join('')}</section>
${B.dortlu('spor')}</div></div>`;
    },
    footer: () => `<footer class="ft"><div class="kap"><div class="ft-ust">${logo('ters')}<div class="ft-sos">${sosyal()}<a href="/rss.xml">RSS</a></div></div><div class="ft-izg"><section><h2>Kategoriler</h2><ul>${katListe()}</ul></section><section><h2>Kurumsal</h2><ul>${kurumsal()}</ul></section><section><h2>${esc(S.name)}</h2><p>${esc(S.aciklama)}</p></section></div><p class="ft-alt">${telif}</p></div></footer>`,
  };

  // 8) SANAYİ — sarı-mavi, bölünmüş manşet, büyük numaralı ilk 5, koyu ekonomi bandı
  D.sanayi = {
    header: (aktif) => `<header class="hd"><div class="hd-serit"><div class="kap"><span>${tarihUzun}</span><span>${esc(S.ilce)} · Sanayi · Ekonomi · İstihdam</span></div></div>
<div class="hd-ana"><div class="kap hd-ic">${logo('ters')}<nav class="hd-menu" aria-label="Ana menü"><ul>${menu(aktif)}</ul></nav></div></div></header>`,
    anasayfa: () => {
      const [m] = al(1), ilk5 = al(5);
      return `<div class="kap">${m ? `<section class="sn-bol">${gorsel(m, true, true)}<div class="ki">${katEt(m)}<h2 class="hb"><a href="${m.url}">${esc(m.baslik)}</a></h2><p>${esc(m.spot)}</p><a class="btn" href="${m.url}">Haberi oku</a></div></section>` : ''}
${ilk5.length ? `<section class="sn-5">${ilk5.map((h, i) => `<a href="${h.url}"><b>${i + 1}</b><span>${esc(h.baslik)}</span></a>`).join('')}</section>` : ''}
<div class="g2">${B.ucBolum('gundem')}${B.ucBolum('yerel-yonetim')}</div></div>
<section class="sn-ekonomi"><div class="kap">${blokBas('Sanayi ve Ekonomi', '/kategori/ekonomi/')}<div class="g4">${katAl('ekonomi', 4).map((h) => K.dikey(h, { kat: false, spot: true })).join('')}</div></div></section>
<div class="kap"><div class="izg-yan"><div>${B.buyukListe('egitim', 4)}${B.buyukListe('spor', 4)}</div><aside class="yan">${numarali('Son Haberler', haberler.slice(0, 6))}${ihbar()}</aside></div>
<div class="g3">${['saglik', 'kultur-sanat', 'yasam'].map((s) => B.kutu(s, 4)).join('')}</div></div>`;
    },
    footer: () => `<footer class="ft"><div class="kap ft-izg"><section><h2>Kategoriler</h2><ul>${katListe()}</ul></section><section><h2>Kurumsal</h2><ul>${kurumsal()}</ul></section>
<section><h2>İletişim</h2><p>${esc(S.kunye.adres)}<br>${esc(S.kunye.telefon)}<br><a href="mailto:${esc(S.kunye.eposta)}">${esc(S.kunye.eposta)}</a></p><div class="ft-sos">${sosyal()}<a href="/rss.xml">RSS</a></div></section></div>
<div class="kap ft-dev" aria-hidden="true">${esc(S.name)}</div><div class="kap ft-alt">${telif}</div></footer>`,
  };

  const sec = D[T.duzen] || D.portal;
  return { header: sec.header, footer: sec.footer, anasayfa: () => { kullanilan.clear(); return sec.anasayfa(); } };
};
