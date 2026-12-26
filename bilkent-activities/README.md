<a href="https://github.com/club-mini-hackathon-teams/takim1/tree/main/bilkent-activities"><picture><source media="(prefers-color-scheme: dark) and (max-width: 500px)" srcset="docs/hero-dark-narrow.svg"><source media="(max-width: 500px)" srcset="docs/hero-light-narrow.svg"><source media="(prefers-color-scheme: dark)" srcset="docs/hero-dark.svg"><img src="docs/hero-light.svg" alt="Bilkent Activities: kampüste ne varsa tek panoda" width="100%"></picture></a>

SRS'teki GE 250 etkinlikleri ve kampüs etkinlikleri aynı panoda durur. SRS'te kaydolduğun etkinlik için **1 gün** ve **2 saat** kala mail gelir.

<sub>GDGoC Bilkent Mini Hackathon · Takım 1</sub>

## Neden

- Okul genelindeki etkinlikler e-postayla geliyor; kulüp etkinlikleri ve GE 250 aktiviteleri gelen kutusunda kayboluyor.
- Öğrenciler GE 250 (Collegiate Activities) etkinliklerine SRS'ten kaydoluyor, sonra unutuyor.
- Kampüste neler olduğunu tek yerden gösteren bir platform yok.

## Pano

<img src="docs/pano.jpg" alt="Üstte öğrencinin kendi panosu, altta tarih, yer ve GE 250 mührüyle iğnelenmiş güncel etkinlikler" width="100%">

- Etkinlikler mantar panoya iğnelenmiş notlardır: güncel ve geçmiş sekmeleri, sayfa başına 10 etkinlik.
- **Panom** sana aittir. Bir notu Panom'a sürükle, katılırsın; ekranın kenarındaki "İptal" şeridine sürükle, not ve hatırlatması kalkar.
- SRS kaydın bundan etkilenmez, sadece hatırlatması kapanır. Geçmiş etkinlikler sürüklenemez.
- Etkinlik sayfasından katılabilir, ayrılabilir ve Google Takvim'e ekleyebilirsin.
- Sayfa yenilenmez: Turbo ve Stimulus yalnızca değişen kısmı günceller.

### Hatırlatmalar

<img src="docs/hatirlatmalar.jpg" alt="Profil sayfasındaki hatırlatma listesi: her satırda etkinlik, gönderim zamanı, İptal et ve Şimdi gönder" width="100%">

Her hatırlatma bir kez gider, iptal edilen hiç gitmez. Profilinden iptal edip yeniden kurabilir, demo için **Şimdi gönder** ile hemen yollayabilirsin.

### Üç tema

| Kâğıt | Gece | Bilkent |
|---|---|---|
| <img src="docs/tema-kagit.jpg" alt="Kâğıt teması" width="260"> | <img src="docs/tema-gece.jpg" alt="Gece teması" width="260"> | <img src="docs/tema-bilkent.jpg" alt="Bilkent teması" width="260"> |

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

| Parça | Ne yapıyor |
|---|---|
| **Admin eklentisi** | SRS'teki GE 250 sayfasında simgesine tıklanınca "Activities" tablosunu siteye aktarır. "Past Activities" ve "Registered Activities" aktarılmaz. |
| **Öğrenci eklentisi** | SRS kaydı kabul edince hatırlatmaları kurar, SRS'te Cancel'a basılınca siler. Etkinlik doluysa hiçbir şey kurmaz. |
| **Hatırlatma servisi** | Zamanı gelen maili [Resend](https://resend.com) ile gönderir. `RESEND_API_KEY` yoksa sunucu konsoluna yazar. |

<details>
<summary><b>SRS'te etkinlik dolu çıkarsa ya da kayıt iptal edilirse</b></summary>
<br>

SRS'te Register'a basınca `confirm()` çıkıyor; OK'tan sonra etkinlik doluysa `alert()` geliyor. Öğrenci kaydını Cancel ile iptal de edebiliyor.

- Öğrenci eklentisi `confirm`/`alert`'i sayfanın kendi bağlamında sarmalar ve anında geri bildirim verir: "Kayıt gönderildi…", "Etkinlik dolu, hatırlatma kurulmadı."
- **Asıl doğruluk kaynağı sayfadaki kayıt listesidir.** Her ziyarette listenin tamamı gönderilir, sunucu farkı hesaplar. Böylece dolu çıkan etkinlik, iptal edilen kayıt ve telefondan yapılan kayıt kendiliğinden doğru işlenir. Aynı liste iki kez gönderilirse hiçbir şey değişmez.

</details>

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

<details>
<summary><b>Demo hesapları</b></summary>
<br>

`npm run seed` 30 etkinlik (22 güncel, 8 geçmiş) ve 7 hesap yükler:

| Hesap | Email | Şifre |
|---|---|---|
| Admin | `admin@bilkent.edu.tr` | `password123` |
| Öğrenci | `ogrenci01@ug.bilkent.edu.tr` … `ogrenci06@…` | `password123` |

</details>

<details>
<summary><b>Mail gönderimi (Resend)</b></summary>
<br>

Resend.com'da hesap açıp bir API anahtarı oluştur ve `.env` içindeki `RESEND_API_KEY`'e yaz. Doğrulanmış bir alan adı yokken Resend yalnızca `onboarding@resend.dev` adresinden ve **Resend hesabının kendi mail adresine** gönderir; herkese göndermek için alan adını doğrulayıp `MAIL_FROM`'u değiştir.

</details>

### Eklentiler

1. Chrome'da `chrome://extensions`, sonra **Geliştirici modu**, sonra **Paketlenmemiş öğe yükle**: `extensions/admin` ve `extensions/student`.
2. Aynı tarayıcıda siteye giriş yap. Token ya da ayar yok: eklenti, sitede kim giriş yaptıysa onun adına çalışır (site başka adresteyse popup'taki "Site adresi"nden değiştir; varsayılan `http://localhost:3001`).
3. **Admin:** SRS'te GE 250 sayfasındayken admin eklentisinin simgesine tıkla. "Activities" tablosundaki etkinlikler siteye aktarılır ("Past Activities" ve "Registered Activities" aktarılmaz).
4. **Öğrenci:** SRS'te bir etkinliğe kaydol. SRS kaydı kabul edip etkinlik "Registered Activities"e düşünce hatırlatma kurulur; SRS'te Cancel'a basınca silinir. Hatırlatmalar sitede de iptal edilip tekrar kurulabilir.

Ayrıntılar: [`extensions/README.md`](extensions/README.md). SRS sayfasının yapısı değişirse sadece `srs-selectors.js` güncellenir.

## Gizlilik ve güvenlik

- Eklentiler sadece `stars.bilkent.edu.tr` üzerindeki GE 250 sayfasında (`/ge250/srs/`) çalışır. Şifre ya da çerez okumaz, kullanıcı adına tıklamaz veya kayıt yapmaz.
- Eklentiler siteyle, kullanıcının sitedeki oturumuyla konuşur; başka bir siteye veri gitmez. Admin işlemleri sunucuda ayrıca kontrol edilir.
- Şifreler `scrypt` ile hash'lenir. SRS'ten gelen metinler sayfada her zaman kaçışlanarak (escape) gösterilir.

## Geliştirme

<details>
<summary><b>API</b></summary>
<br>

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

</details>

<details>
<summary><b>Proje yapısı</b></summary>
<br>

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

</details>

<details>
<summary><b>Testler</b></summary>
<br>

```bash
npm test                                   # web, API ve uçtan uca akış testleri
node extensions/fixtures/check-parser.mjs  # SRS sayfası parser'ı (örnek sayfa üzerinde)
```

21 test, demodaki akışın tamamını gerçek HTTP uçları üzerinden çalıştırır: admin aktarır, öğrenci kaydolur, eklenti site oturumuyla bağlanır, SRS senkronize olur, iptal edilen kayıt kalkar, sitede iptal edilen hatırlatma geri gelmez ve hatırlatma bir kez gider. Güncel/geçmiş sekmeleri, sayfa başına 10 etkinlik sayfalaması ve Panom'dan sürükleyerek kaldırma da test edilir (SRS hatırlatması senkronizasyondan sonra da kapalı kalır).

Eklentiler gerçek SRS GE 250 sayfasında da denendi: admin eklentisi Activities tablosundaki 56 etkinliği hatasız aktardı, öğrenci eklentisi 16 kaydı doğru okudu.

</details>

<details>
<summary><b>Süreç</b></summary>
<br>

- Her değişiklik kendi branch'inde geliştirildi (`feat/`, `fix/`, `test/`, `docs/`, `chore/`), commit mesajları Conventional Commits formatında yazıldı ve PR ile `main`'e birleştirildi.
- Proje önce Rails ile başladı. Hackathon kuralı yalnızca JavaScript, TypeScript veya Python'a izin verdiği için Node.js'e (Express + EJS + SQLite) taşındı.

</details>

## Yol haritası

- Okul duyuru maillerini **Gemini API** ile etkinliğe çevirmek
- Doğrulanmış alan adıyla herkese mail, SMS hatırlatması
- Öğrenci Etkinlikleri Birimi onaylı kulüp hesapları
- Google Takvim ile çift yönlü senkronizasyon

## Takım

[akifnar](https://github.com/akifnar) · [berkeerdogan06](https://github.com/berkeerdogan06) · [ens159](https://github.com/ens159) · [yusifahmadzada2008](https://github.com/yusifahmadzada2008) · [akinerdemkagan-c](https://github.com/akinerdemkagan-c)
