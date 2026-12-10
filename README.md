# Ankara Yerel Haber Siteleri

8 ilçe haber sitesi tek bir motorla üretilir. Her alan adının kendi klasörü, ayarları ve içeriği vardır; tasarım, SEO ve otomasyon ortaktır.

Her site, `site.json > tema.duzen` ile seçilen **ayrı bir sayfa düzeni** kullanır. Düzenler yalnızca renk değil; üst bilgi, manşet, ana sayfa blokları ve alt bilgi yapısı bakımından da birbirinden farklıdır.

| Klasör | Site | Düzen (`tema.duzen`) | Ana sayfa kurgusu |
|---|---|---|---|
| `yenimahalleajans.com` | Yenimahalle Ajans | `portal` | Kırmızı menü bandı, kayan son dakika şeridi, 1-8 numaralı slider manşet ve sürmanşetler, kategori blokları, koyu foto galeri bandı, yazarlar |
| `mamaksondakika.com` | Mamak Son Dakika | `sondakika` | Siyah yapışkan üst bilgi ve "CANLI" rozeti, saatli turuncu şerit, dev büyük harfli manşet ve "Dakika Dakika" akışı, saatli flaş kartlar |
| `cankayakulis.com` | Çankaya Kulis | `gazete` | Serif gazete künyesi, üç sütunlu ön sayfa (Kısa Kısa, manşet, Kulis), "Görüş" köşe alanı, çizgili gazete sütunları |
| `etimesgutbulten.com` | Etimesgut Bülten | `modern` | Hap menü, gündem çipleri, bento manşet, gölgeli kartlar, "Editörün Seçimi" ve yatay kaydırmalı kategori şeritleri |
| `golbasipostasi.com` | Gölbaşı Postası | `dergi` | Ortalanmış zarif logo, tam genişlik kapak fotoğrafı, "Bu Hafta" dikey kartları, zikzak öne çıkanlar, dalgalı alt bilgi |
| `keciorengundem.com` | Keçiören Gündem | `yogun` | Bordo bant, etiket satırı, üç sütunlu manşet (saatli son dakika, küçük resimli slider, sürmanşet), kutu kategori blokları |
| `pursaklarpusula.com` | Pursaklar Pusula | `topluluk` | Ortalı yuvarlak logo, hap menü, duyuru şeridi, solda mahalle rehberi, yazar imzalı haber akışı |
| `sincankulis.com` | Sincan Kulis | `sanayi` | Sarı şerit ve mavi üst bilgi, ikiye bölünmüş manşet, büyük numaralı "İlk 5", koyu "Sanayi ve Ekonomi" bandı, dev logolu alt bilgi |

Bir sitenin düzenini değiştirmek için `tema.duzen` değerini yukarıdaki sekiz addan biriyle değiştirip derlemeniz yeterli. Düzenlerin kodu `_motor/duzen.js`, görünümü `_motor/duzen.css` dosyasındadır.

Her sitede kurgusal demo künye (şirket unvanı, MERSİS, vergi no, adres), `iletisim@ / haber@ / reklam@ / kvkk@alanadi` e-postaları, 3 kurgusal yazar ve 25 civarı demo haber bulunur. Demo görseller yazı içermeyen, konuya göre çizilmiş temsilî illüstrasyonlardır; yayında gerçek fotoğraflarla değiştirilmelidir.

> Demo içerikler (haberler, yazarlar, kulüp adları) **kurgusaldır**. Yayına çıkmadan önce silinmelidir.

---

## 1. Hızlı başlangıç

Tek gereksinim **Node.js 18+** (ek paket yok, `npm install` gerekmez).

```bash
node _motor/build.js yenimahalleajans.com     # tek siteyi derle
node _motor/build.js --tum                    # 8 sitenin hepsini derle
node _motor/onizle.js --tum                   # 8 siteyi önizle (boş port otomatik seçilir, liste tarayıcıda açılır)
```

Windows'ta **`ONIZLE.bat`** dosyasına çift tıklamanız yeterli: 8 siteyi derler ve tarayıcıda hepsinin listesini açar (genelde http://127.0.0.1:4800, port doluysa bir sonraki boş port seçilir; adresler siyah pencerede yazar). Bunun için bilgisayarda [Node.js](https://nodejs.org) kurulu olmalıdır.

Derlenen site `<alanadi>/dist/` klasörüne yazılır. Bu klasör olduğu gibi herhangi bir statik barındırmaya (Cloudflare Pages, Netlify, GitHub Pages, cPanel) yüklenebilir. Sunucu tarafında PHP, veritabanı veya eklenti yoktur; bu yüzden hızlı, ucuz ve güvenlidir.

## 2. Klasör yapısı

```
haber siteleri/
├─ _motor/                 Ortak motor (tüm siteler bunu kullanır)
│  ├─ build.js             Statik site üreticisi
│  ├─ gunluk-yayin.js      Günlük otomatik yayın betiği
│  ├─ lib.js               Markdown, tarih, slug yardımcıları
│  ├─ style.css            Ortak, mobil öncelikli temel stil (sayfaya gömülür)
│  ├─ duzen.js             8 farklı sayfa düzeni (header, ana sayfa, footer)
│  ├─ duzen.css            Düzenlerin stilleri
│  ├─ onizle.js            Yerel önizleme sunucusu
│  └─ kurumsal/            Hakkımızda, Künye, Yayın İlkeleri... şablonları
├─ yenimahalleajans.com/
│  ├─ site.json            Sitenin adı, rengi, kategorileri, yazarları, künyesi
│  ├─ icerik/              Yayımlanan haberler (.md)
│  ├─ kuyruk/              Yayın sırası bekleyen taslaklar (.md)
│  ├─ statik/img/          Logo, varsayılan paylaşım görseli, haber görselleri
│  ├─ kurumsal/            (isteğe bağlı) Bu siteye özel kurumsal sayfa metni
│  └─ dist/                Derlenmiş site (otomatik oluşur, elle düzenlenmez)
├─ ...diğer 7 site (aynı yapı)
└─ _motor/github-actions/gunluk-yayin.yml   Her gün 09:05'te çalışan otomasyon (GitHub'a yüklerken .github/workflows/ içine taşıyın)
```

## 3. Bir haber dosyası

`icerik/2026-12-10-batikentte-yol-calismasi.md`:

```markdown
---
baslik: Batıkent'te kış öncesi yol bakım çalışmaları başladı
spot: 120-155 karakterlik özet. Meta açıklama, sosyal medya ve Google'da görünür.
tarih: 2026-12-10 09:00
guncelleme: 2026-12-10 14:30          (isteğe bağlı)
kategori: gundem
yazar: selin-aydemir
gorsel: /img/haber/batikentte-yol-calismasi.jpg   (1200x675 px, statik/ içinde)
gorselAlt: Batıkent'te yol bakım çalışması yapan ekipler
gorselKaynak: Yenimahalle Ajans                   (isteğe bağlı)
etiketler: yol bakım, Batıkent, kış hazırlığı
konum: Batıkent                                   (isteğe bağlı)
seoBaslik: Arama sonucunda farklı başlık istenirse (isteğe bağlı)
taslak: evet                                      (yayımlanmasın istenirse)
---
Giriş paragrafı...

## Ara başlık (H2)

Metin. **Kalın**, *italik*, [bağlantı](https://...) desteklenir.

> Alıntı

- Liste maddesi
```

- **İleri tarihli haber:** `tarih` gelecekteyse haber o saate kadar sitede görünmez, zamanı gelince bir sonraki derlemede yayına girer. Bir aylık içeriği önceden yükleyip otomatik yayınlatabilirsiniz.
- **Görsel küçük sürümü:** `haber.jpg` yanında `haber-k.jpg` (480x270) varsa listelerde o kullanılır, sayfa hızlanır.
- Derleme sırasında motor; 110 karakteri aşan başlık, 160 karakteri aşan spot, kısa içerik, eksik görsel ve yinelenen adres için **uyarı** verir.

## 3a. Tasarımı değiştirmek (tema)

Her sitenin görünümü `site.json` içindeki `renk` ve `tema` alanlarıyla belirlenir; kod değiştirmeye gerek yoktur. `duzen` ana sayfayı, üst ve alt bilgiyi; diğer alanlar haber, kategori ve kurumsal sayfaların ayrıntılarını belirler.

| Alan | Seçenekler |
|---|---|
| `duzen` (sayfa düzeni) | `portal` · `sondakika` · `gazete` · `modern` · `dergi` · `yogun` · `topluluk` · `sanayi`. Üst bilgiyi, ana sayfanın tamamını ve alt bilgiyi belirler (ayrıntı en üstteki tabloda). |
| `kenar` (kategori ve arşiv sayfalarında kenar çubuğu) | `sag` · `sol` |
| `haber` (haber sayfası) | `klasik` · `genis-gorsel` fotoğraf başlığın üstünde · `ortali` ortalı başlık, tek sütun · `kapak` başlık fotoğrafın üstünde |
| `kart` | `duz` · `cizgili` (üst çizgili, köşesiz) · `golge` (beyaz gölgeli kutu) |
| `bolum` (bölüm başlıkları) | `cizgi` · `blok` (renkli etiket) · `nokta` (sol çubuk) |
| `baslik` | `normal` · `agir` (kalın, manşet büyük harf) · `zarif` |
| `renk2`, `zemin`, `kartZemin`, `yazi`, `kose` | İkinci renk, sayfa zemini, kutu zemini, yazı rengi, köşe yuvarlaklığı (ör. `"10px"`) |
| `fontBaslik`, `fontGovde` | CSS yazı tipi yığını. Hız için sistem fontları kullanılır (indirme yok). |

## 4. Günde 1 haber: tam otomatik yayın

`_motor/gunluk-yayin.js` her site için sırayla şunu yapar:

1. Bugün yayımlanmış bir haber varsa (ya da bugüne ileri tarihli haber konmuşsa) dokunmaz.
2. Yoksa **`kuyruk/`** klasöründeki ilk taslağı (dosya adına göre sıralı) bugünün tarihiyle `icerik/`e taşır.
3. Kuyruk boşsa ve `ANTHROPIC_API_KEY` tanımlıysa **yapay zekâ ile haber üretir**:
   - `site.json → yapayZeka.kaynakRss` listesine bir RSS adresi eklerseniz (ör. belediyenin ya da kaymakamlığın duyuru akışı) henüz kullanılmamış en yeni duyuruyu alır ve ondan **özgün bir haber** yazdırır. Kaynak bağlantısı haberin altına eklenir.
   - RSS yoksa olay **uydurmayan**, ilçe sakinlerine faydalı **rehber içerik** yazdırır (resmî işlemler, sağlık, ulaşım, mevsimsel öneriler).
   - `dogrudanYayinla: false` yaparsanız üretilen haber `taslak: evet` olarak kaydedilir; editör onaylayınca yayına girer.
4. Siteyi derler, `--ping` verilmişse yeni adresi **IndexNow** ile Bing ve Yandex'e anında bildirir.

```bash
node _motor/gunluk-yayin.js --tum --ping
```

### Otomasyonu çalıştırmak (önerilen kurulum)

1. Bu klasörü özel (private) bir **GitHub** deposuna yükleyin.
2. **Cloudflare Pages**'te her site için bir proje açın (adı `yenimahalleajans-com` biçiminde) ve alan adını bağlayın. Ücretsizdir.
3. GitHub deposunda *Settings → Secrets* altına `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` ve (yapay zekâ kullanılacaksa) `ANTHROPIC_API_KEY` ekleyin.
4. `_motor/github-actions/gunluk-yayin.yml` dosyasını depoda `.github/workflows/` klasörüne taşıyın. Bu iş akışı her gün **09:05**'te çalışır: haberleri ekler, değişiklikleri depoya kaydeder ve 8 siteyi yayına yükler. *Actions* sekmesinden elle de tetiklenebilir.

Bilgisayarınızdan çalıştırmak isterseniz Windows Görev Zamanlayıcı ile her gün `node _motor\gunluk-yayin.js --tum --ping` komutunu çalıştırıp `dist` klasörlerini barındırmaya yükleyebilirsiniz; ancak bilgisayar kapalıyken yayın aksar.

### Görseller

Yapay zekâ ile üretilen haberde görsel yoksa `statik/img/varsayilan.jpg` kullanılır. Google Discover ve Haberler için **her habere özgün, en az 1200 px genişliğinde gerçek bir fotoğraf** çok daha iyi sonuç verir. Kendi çektiğiniz fotoğraflar, kurum basın bültenlerindeki görseller (izinle) veya lisanslı stok kullanın. Demodaki görseller yalnızca yer tutucudur.

## 5. SEO ve Google News için yapılanlar

**Sayfa yapısı**
- Her sayfada tek **H1** (haber başlığı / kategori adı / ana sayfa başlığı), bölümler **H2**, kart başlıkları **H3**. Haber gövdesindeki `##` ara başlıklar H2 olur; 3'ten fazlaysa otomatik "Haberin başlıkları" içindekiler kutusu çıkar.
- Temiz ve kalıcı adresler: `/haber/batikentte-yol-calismasi/`, `/kategori/egitim/`, `/yazar/selin-aydemir/`.
- Türkçe karakterden arındırılmış slug, canonical etiketi, sayfalama (`/sayfa/2/`), boş listelerde `noindex`.
- Etiket sayfaları bilinçli olarak üretilmiyor (ince/yinelenen içerik riski).

**Meta ve yapılandırılmış veri (JSON-LD)**
- `title`, `description`, `canonical`, `robots: max-image-preview:large` (Discover için şart), Open Graph, Twitter kartı, `article:published_time / modified_time / section / tag`.
- **NewsArticle** (başlık, görsel 1200x675, yayın ve güncelleme tarihi, yazar sayfası bağlantısı, yayıncı, bölüm, kelime sayısı, konum)
- **NewsMediaOrganization**: logo, adres, iletişim ve Google'ın güvenilirlik sinyali olarak okuduğu `publishingPrinciples`, `correctionsPolicy`, `ethicsPolicy`, `masthead`, `verificationFactCheckingPolicy` bağlantıları
- **BreadcrumbList**, **WebSite**, **CollectionPage + ItemList**, **ProfilePage + Person** (yazar sayfaları), **AboutPage**, **ContactPage**

**Dosyalar**
- `sitemap.xml` (dizin) → `sitemap-news.xml` (Google News: yalnızca son 48 saat), `sitemap-haberler.xml` (görsel bilgisiyle), `sitemap-sayfalar.xml`
- `robots.txt` (site haritalarını gösterir, arama ve yapay zekâ tarayıcılarına açık)
- `rss.xml` (son 50 haber, görselli; Google News ve haber toplayıcılar için)
- `llms.txt` ve `llms-full.txt` (ChatGPT, Claude, Perplexity gibi yapay zekâ arama motorlarının siteyi anlaması için özet ve tam metin)
- `site.webmanifest`, `favicon.svg`, `404.html`, IndexNow anahtar dosyası, `_headers` (önbellek ve güvenlik başlıkları)

**Hız (Core Web Vitals)**
- Sıfır JavaScript (GA4 eklenmedikçe), CSS sayfaya gömülü (~8 KB), sistem fontları (font indirme yok).
- Manşet görseli `fetchpriority="high"` ve `preload`, diğerleri `loading="lazy"`; tüm görsellerde genişlik/yükseklik (kayma yok), `srcset` ile mobilde küçük görsel.

**Google News güven sayfaları** (her sitede otomatik): Hakkımızda, Künye, Yayın İlkeleri (doğrulama ve yapay zekâ kullanım politikası dahil), Düzeltme ve Cevap Hakkı, Gizlilik Politikası ve KVKK Aydınlatma Metni, Çerez Politikası, Kullanım Koşulları, İletişim, yazar profil sayfaları. Her haberde yazar adı, yayın ve güncelleme tarihi görünür.

## 6. Yayına çıkış kontrol listesi (her site için)

1. `site.json`: `"demo": false` yapın, **künye** bilgilerini (şirket unvanı, imtiyaz sahibi, sorumlu müdür, adres, telefon, MERSİS, vergi no) gerçek bilgilerle değiştirin, gerçek **yazarları** ekleyin. Demo künyedeki tüm bilgiler uydurmadır.
2. `icerik/` içindeki demo haberleri ve `statik/img/haber/` içindeki demo görselleri silin.
3. `statik/img/logo.png` (512x512) ve `statik/img/varsayilan.jpg` (1200x675) dosyalarını gerçek logo ile değiştirin.
4. Sosyal medya hesaplarını `sosyal`, Google Analytics kimliğini `analytics.ga4` alanına yazın.
5. Alan adını barındırmaya bağlayın; `www` kullanılmıyorsa `site.json → url` değerini güncelleyin.
6. **Google Search Console**'a siteyi ekleyin, `sitemap.xml` ve `sitemap-news.xml` gönderin.
7. **Bing Webmaster Tools** ve **Yandex Webmaster**'a ekleyin (Türkiye'de Yandex trafiği önemlidir; IndexNow ikisine de anında bildirir).
8. **Google Publisher Center**'da yayını oluşturun: site adresi, logo, kategoriler ve RSS (`/rss.xml`) ekleyin.
9. İlk haftalarda düzenli yayın yapın; Google News, belirli bir süre istikrarlı ve özgün yayın yapan siteleri daha kolay gösterir.

## 7. Dürüst bir not: yapay zekâ içeriği ve Google

Google'ın **spam politikaları** "ölçekli içerik kötüye kullanımı" (az özgün değer taşıyan, toplu üretilmiş içerik) ile yanıltıcı/uydurma haberi açıkça cezalandırır; Google News'te bu siteler görünmez ya da çıkarılır. 8 site birbirine çok benzer ve aynı şablonla toplu içerik üretirse **site ağı** olarak algılanma riski de artar. Bu yüzden motor:

- yapay zekâya olay, isim, rakam, alıntı **uydurmamasını** söyler ve haberleri ya gerçek bir kaynağa (RSS) dayandırır ya da rehber içerikle sınırlar,
- isterseniz yapay zekâ içeriğini **taslak** olarak bekletir (`dogrudanYayinla: false`).

En iyi sonuç için önerimiz: belediye, kaymakamlık, muhtarlık ve okul duyurularını RSS ile beslemek, haftada birkaç kez gerçek yerel haber (fotoğraflı) eklemek, her siteye farklı yazar ve renk vermek, ve üretilen haberlere yayından önce kısa bir insan kontrolü koymak.

## 8. Yeni bir site eklemek

1. Mevcut bir site klasörünü kopyalayın, adını yeni alan adı yapın.
2. `site.json` içinde `domain`, `url`, `name`, `kisaAd`, `ilce`, `renk`, `indexNowKey` (32 karakterlik rastgele dize) ve künyeyi değiştirin.
3. `icerik/` ve `kuyruk/` klasörlerini boşaltın. Derleyin: `node _motor/build.js yenialanadi.com`.
