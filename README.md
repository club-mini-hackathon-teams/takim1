<a href="https://github.com/club-mini-hackathon-teams/takim1/tree/main/bilkent-activities"><picture><source media="(prefers-color-scheme: dark) and (max-width: 500px)" srcset="bilkent-activities/docs/hero-dark-narrow.svg"><source media="(max-width: 500px)" srcset="bilkent-activities/docs/hero-light-narrow.svg"><source media="(prefers-color-scheme: dark)" srcset="bilkent-activities/docs/hero-dark.svg"><img src="bilkent-activities/docs/hero-light.svg" alt="Bilkent Activities: kampüste ne varsa tek panoda" width="100%"></picture></a>

> Bu repoda iki proje var:
> - [`bilkent-activities/`](bilkent-activities/): etkinlik sitesi ve SRS GE 250 Chrome eklentileri (bu README)
> - [`browser-extension/`](browser-extension/): site kurmadan çalışan GE 250 mail hatırlatıcısı ([aşağıda](#ge250-hatırlatıcı-browser-extension))

**SRS'teki GE 250 etkinlikleri ve kampüs etkinlikleri tek panoda; SRS'te kaydolduğun etkinliği unutmazsın.**

GDGoC Bilkent Mini Hackathon · Takım 1

---

## Problem

- Okul genelindeki etkinlikler e-postayla geliyor, ama kulüp etkinlikleri ve GE 250 aktiviteleri gelen kutusunda kayboluyor.
- Öğrenciler GE 250 (Collegiate Activities) için etkinliklere SRS üzerinden kaydoluyor, sonra etkinliği unutuyor.
- Kampüste neler olduğunu tek yerden gösteren bir platform yok.

## Çözüm

| Parça | Ne yapıyor |
|---|---|
| **Web sitesi** | Email ve şifre ile kayıt (hatırlatmalar bu adrese gider). Etkinlik panosu: etkinlikler mantar panoya iğnelenmiş notlar olarak görünür; iki sekme var ("Güncel etkinlikler" ve "Geçmiş etkinlikler"), sayfa başına 10 etkinlik ve sayfalama. Etkinlik detayı, katıl/ayrıl, Google Takvime ekle. **Panom**: giriş yapan kullanıcının kendi mantar panosu; bu haftanın etkinlikleri birkaç sıra halinde, yanında küçük yapışkan notlar (bu hafta, SRS kaydı, sıradaki hatırlatma). Güncel bir etkinlik notunu Panom'a (ya da sürüklerken ekranın üstünde beliren "📌 Panoma bırak" şeridine; sayfanın altından da çalışır) sürükleyince katılırsın. Panom'daki notu ekranın sol/sağ kenarında beliren kırmızı "İptal" şeritlerine sürükleyince not ve hatırlatması kalkar (SRS kaydı korunur, sadece hatırlatması kapanır). Geçmiş etkinlikler sürüklenemez. Profilde hatırlatmalar: her biri iptal edilip tekrar kurulabilir, demo için "Şimdi gönder" ile hemen gönderilebilir. Hiçbir yerde sayfa yenilenmez: Turbo + Stimulus ile sadece değişen kısım güncellenir. Sağ üstte tema düğmesi (Kâğıt / Gece / Bilkent), daire şeklinde açılan geçiş animasyonuyla; seçim localStorage'da saklanır. Etkileşimli arka plan: farenin arkasında kare pikseller temanın renkleriyle yanıp söner. |
| **Admin eklentisi** | Admin SRS'te GE 250 sayfasındayken eklenti simgesine tıklar; eklenti sayfanın GE 250 olduğunu kontrol eder ve **"Activities"** tablosundaki etkinlikleri siteye aktarır ("Past Activities" ve "Registered Activities" aktarılmaz). Etkinlikler panoda **GE 250** mührüyle görünür. |
| **Öğrenci eklentisi** | Öğrenci SRS'te Register'a basıp onaylar, SRS kaydı kabul ederse etkinlikten 1 gün ve 2 saat önce hatırlatma gönderilir. SRS'te Cancel ile iptal ederse hatırlatma silinir. Etkinlik dolu çıkarsa hiçbir şey kurulmaz. |
| **Hatırlatma maili** | Zamanı gelen hatırlatma [Resend](https://resend.com) ile mail olarak gönderilir (`RESEND_API_KEY` yoksa sunucu konsoluna yazılır). Her hatırlatma bir kez gider; iptal edilen hiç gitmez. |

### SRS'teki "dolu" ve "iptal" durumları
SRS'te Register'a basınca `confirm()` çıkıyor; OK'tan sonra etkinlik doluysa `alert()` geliyor. Öğrenci kaydını Cancel ile iptal de edebiliyor.

- Öğrenci eklentisi `confirm`/`alert`'i sayfanın kendi bağlamında sarmalar ve anında geri bildirim verir: "Kayıt gönderildi…", "Etkinlik dolu, hatırlatma kurulmadı."
- **Asıl doğruluk kaynağı sayfadaki kayıt listesidir.** Her ziyarette listenin tamamı gönderilir, sunucu farkı hesaplar. Böylece dolu çıkan etkinlik, iptal edilen kayıt ve telefondan yapılan kayıt kendiliğinden doğru işlenir. Aynı liste iki kez gönderilirse hiçbir şey değişmez.

## Nasıl çalışıyor

```mermaid
flowchart LR
  subgraph Admin
    A[SRS GE 250 sayfası] -->|admin eklentisi okur| B[POST /api/srs_events]
  end
  subgraph Öğrenci
    C[SRS'te Register / Cancel] -->|öğrenci eklentisi kayıt listesini okur| D[PUT /api/registrations]
  end
  B --> E[(SQLite)]
  D --> E
  E --> F[Etkinlik panosu]
  E --> G[Hatırlatma servisi<br/>1 gün ve 2 saat kala]
```

## Kurulum

Gereksinim: **Node.js 22.5+** (veritabanı için Node'un yerleşik `node:sqlite` modülü kullanılıyor; ayrı bir veritabanı sunucusu gerekmez).

```bash
git clone https://github.com/club-mini-hackathon-teams/takim1.git
cd takim1/bilkent-activities
npm install
npm run seed     # 30 etkinlik (22 güncel, 8 geçmiş) ve 7 hesap
cp .env.example .env   # isteğe bağlı: RESEND_API_KEY, PORT, SITE_URL
npm start        # http://localhost:3001 (.env'deki PORT; yoksa 3000)
```

**Mail (Resend):** resend.com'da hesap açıp bir API anahtarı oluştur ve `.env` içindeki `RESEND_API_KEY`'e yaz. Doğrulanmış bir alan adı yokken Resend yalnızca `onboarding@resend.dev` adresinden ve **Resend hesabının kendi mail adresine** gönderir; herkese göndermek için alan adını doğrulayıp `MAIL_FROM`'u değiştir.

`npm run seed` 30 etkinlik (22 güncel, 8 geçmiş) ve 7 hesap yükler:

| Hesap | Email | Şifre |
|---|---|---|
| Admin | `admin@bilkent.edu.tr` | `password123` |
| Öğrenci | `ogrenci01@ug.bilkent.edu.tr` … `ogrenci06@…` | `password123` |

### Eklentiler
1. Chrome'da `chrome://extensions`, sonra **Geliştirici modu**, sonra **Paketlenmemiş öğe yükle**: `extensions/admin` ve `extensions/student`.
2. Aynı tarayıcıda siteye giriş yap. Token ya da ayar yok: eklenti, sitede kim giriş yaptıysa onun adına çalışır (site başka adresteyse popup'taki "Site adresi"nden değiştir; varsayılan `http://localhost:3001`).
3. **Admin:** SRS'te GE 250 sayfasındayken admin eklentisinin simgesine tıkla. "Activities" tablosundaki etkinlikler siteye aktarılır ("Past Activities" ve "Registered Activities" aktarılmaz).
4. **Öğrenci:** SRS'te bir etkinliğe kaydol. SRS kaydı kabul edip etkinlik "Registered Activities"e düşünce hatırlatma kurulur; SRS'te Cancel'a basınca silinir. Hatırlatmalar sitede de iptal edilip tekrar kurulabilir.

Ayrıntılar: [`bilkent-activities/extensions/README.md`](bilkent-activities/extensions/README.md). SRS sayfasının yapısı değişirse sadece `srs-selectors.js` güncellenir.

## API

Eklentiler isteği tarayıcıdaki site oturumuyla (çerez) yapar. Betikler için `Authorization: Bearer <api_token>` da çalışır. Giriş yoksa yanıt `401` olur.

| Uç | Kim | Ne yapar |
|---|---|---|
| `GET /api/me` | herkes | Bağlı kullanıcıyı döner: `{ name, email, is_admin }` |
| `POST /api/srs_events` | admin | GE 250 etkinliklerini SRS id'sine göre ekler ya da günceller |
| `PUT /api/registrations` | öğrenci | SRS'teki kayıtların **tam listesi** ile senkronizasyon |
| `POST /api/registrations/check` | öğrenci | Tek bir SRS etkinliğinin durumunu sorar |

Sitedeki hatırlatma işlemleri (giriş gerekli, sadece kendi hatırlatman): `POST /reminders/:id/cancel`, `POST /reminders/:id/restore`, `POST /reminders/:id/send`.

```http
POST /api/srs_events
{ "events": [ { "srs_id": "1234", "title": "Kariyer Günleri 2026", "location": "B-Z01",
                "starts_at": "2026-12-18T10:30:00Z", "ends_at": "2026-12-18T12:20:00Z" } ] }

200 { "imported": 1, "events": [ { "srs_id": "1234", "id": 7 } ], "errors": [] }
```

```http
PUT /api/registrations
{ "srs_ids": ["1234", "1236"] }

200 { "added": ["1236"], "removed": ["1235"], "unknown": [] }
```

- Sitede iptal edilen hatırlatma, SRS kaydı sürdüğü sürece senkronizasyonla geri gelmez.
- `srs_ids` boş liste olabilir: bu, öğrencinin bütün kayıtlarını iptal ettiği anlamına gelir.
- `srs_ids` hiç gönderilmezse yanıt `400` olur ve hiçbir şey değişmez.
- Geçersiz etkinlik satırları `422` ile ve hangi `srs_id`'de olduğu belirtilerek döner; geçerli satırlar yine de kaydedilir.

## Proje yapısı

```text
src/
  app.js            Express uygulaması (testler de bunu kullanır)
  server.js         sunucu + hatırlatma servisi
  db.js             SQLite şeması, şifre hash'leme (scrypt), email kuralı
  routes/web.js     sayfalar: pano, detay, kayıt/giriş, profil
  routes/api.js     eklenti API'si
  reminders.js      zamanı gelen hatırlatmaları bir kez gönderir (Resend)
  seed.js           örnek veri
views/              EJS şablonları
public/css/app.css  pano görünümü
public/js/          Turbo + Stimulus controller'ları (listing-board, my-board sürükle-bırak,
                    theme, highlighter, password-match) ve pixel_trail.js (arka plan)
extensions/admin    GE 250 listesini siteye aktaran eklenti
extensions/student  SRS kayıtlarını senkronize eden eklenti
test/               node:test testleri
```

## Test

```bash
npm test                                   # web, API ve uçtan uca akış testleri
node extensions/fixtures/check-parser.mjs  # SRS sayfası parser'ı (örnek sayfa üzerinde)
```

21 test, demodaki akışın tamamını gerçek HTTP uçları üzerinden çalıştırır: admin aktarır, öğrenci kaydolur, eklenti site oturumuyla bağlanır, SRS senkronize olur, iptal edilen kayıt kalkar, sitede iptal edilen hatırlatma geri gelmez ve hatırlatma bir kez gider. Güncel/geçmiş sekmeleri, sayfa başına 10 etkinlik sayfalaması ve Panom'dan sürükleyerek kaldırma da test edilir (SRS hatırlatması senkronizasyondan sonra da kapalı kalır).

Eklentiler gerçek SRS GE 250 sayfasında da denendi: admin eklentisi Activities tablosundaki 56 etkinliği hatasız aktardı, öğrenci eklentisi 16 kaydı doğru okudu.

## Gizlilik ve güvenlik
- Eklentiler sadece `stars.bilkent.edu.tr` üzerindeki GE 250 sayfasında (`/ge250/srs/`) çalışır. Şifre ya da çerez okumaz, kullanıcı adına tıklamaz veya kayıt yapmaz.
- Eklentiler siteyle, kullanıcının sitedeki oturumuyla konuşur; başka bir siteye veri gitmez. Admin işlemleri sunucuda ayrıca kontrol edilir.
- Şifreler `scrypt` ile hash'lenir. SRS'ten gelen metinler sayfada her zaman kaçışlanarak (escape) gösterilir.

## GE250 Hatırlatıcı (`browser-extension`)

Siteye üye olmadan, tek başına çalışan Chrome eklentisi. SRS'te **Register**'a basınca etkinliğin adını, saatini ve yerini okur, başlamasına 3 saat kala Bilkent mailine hatırlatma gönderir. Bilgisayar kapalı olsa da mail gider.

```mermaid
flowchart LR
  A[SRS'te Register] -->|eklenti okur| B[Kayıt listesinde doğrulanır]
  B --> C[Google Apps Script]
  C -->|3 saat kala| D[Bilkent maili]
```

**Kurulum**
1. `chrome://extensions` > **Geliştirici modu** > **Paketlenmemiş öğe yükle** > `browser-extension/extension` klasörü.
2. Eklenti simgesine tıkla, Bilkent mailini yaz ve gelen 6 haneli kodu bir kez gir.
3. SRS'te GE 250/251 sayfasında bir etkinliğe kaydol. Sağ altta "hatırlatma kuruldu" yazar.

**Demo:** Eklenti penceresindeki **Demo sayfasını aç** ile SRS'e girmeden denenir. Etkinlikler uydurma, gelen mail gerçektir.

**Siteden farkı:** Sunucu, Node.js veya API anahtarı gerektirmez. Etkinlik panosunu da kullanmak istiyorsan `bilkent-activities` yeterlidir. İki hatırlatıcı eklentisi aynı anda açıksa aynı etkinlik için ikisi de mail gönderebilir.

Dosyalar, testler ve mail servisi: [`browser-extension/README.md`](browser-extension/README.md).

## Yol haritası
- Okul duyuru maillerini **Gemini API** ile etkinliğe çevirmek
- Doğrulanmış alan adıyla herkese mail, SMS hatırlatması
- Öğrenci Etkinlikleri Birimi onaylı kulüp hesapları
- Google Takvim ile çift yönlü senkronizasyon

## Takım

| Ad | Rol |
|---|---|
| _isim_ | _rol_ |
| _isim_ | _rol_ |
| _isim_ | _rol_ |

## Süreç
- Her değişiklik kendi branch'inde geliştirildi (`feat/`, `fix/`, `test/`, `docs/`, `chore/`), commit mesajları Conventional Commits formatında yazıldı ve PR ile `main`'e birleştirildi.
- Proje önce Rails ile başladı. Hackathon kuralı yalnızca JavaScript, TypeScript veya Python'a izin verdiği için Node.js'e (Express + EJS + SQLite) taşındı.
