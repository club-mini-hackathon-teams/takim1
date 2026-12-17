# Bilkent Activities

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
| **Web sitesi** | Sadece Bilkent maili ile kayıt (`@bilkent.edu.tr` ve alt alan adları, ör. `@ug.bilkent.edu.tr`). Etkinlik panosu (Bugün / Bu hafta / Tümü sekmeleri, kategori filtreleri), etkinlik detayı, katıl/ayrıl, Google Takvime ekle, profilde kişisel eklenti anahtarı ve hatırlatmalar. |
| **Admin eklentisi** | Admin SRS'te GE 250 sayfasını açınca etkinlik listesini okur ve siteye aktarır. Etkinlikler panoda **GE 250** mührüyle görünür. |
| **Öğrenci eklentisi** | Öğrenci GE 250 sayfasını açınca **gerçekten kayıtlı olduğu** etkinlikleri okur ve siteyle senkronize eder. Yeni kayıtlara etkinlikten 1 saat önce hatırlatma kurulur, SRS'te iptal edilenler kaldırılır. |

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
  E --> G[Hatırlatma servisi<br/>etkinlikten 1 saat önce]
```

## Kurulum

Gereksinim: **Node.js 22.5+** (veritabanı için Node'un yerleşik `node:sqlite` modülü kullanılıyor; ayrı bir veritabanı sunucusu gerekmez).

```bash
git clone https://github.com/club-mini-hackathon-teams/takim1.git
cd takim1
npm install
npm run seed     # örnek kullanıcılar ve etkinlikler
npm start        # http://localhost:3000  (başka port için: PORT=3001 npm start)
```

| Hesap | Email | Şifre |
|---|---|---|
| Admin | `admin@bilkent.edu.tr` | `password123` |
| Öğrenci | `ogrenci01@ug.bilkent.edu.tr` … `ogrenci06@…` | `password123` |

### Eklentiler
1. Chrome'da `chrome://extensions`, sonra **Geliştirici modu**, sonra **Paketlenmemiş öğe yükle**: `extensions/admin` ve `extensions/student`.
2. Sitede **Profilim** sayfasından eklenti anahtarını kopyala.
3. Eklenti popup'ına site adresini (ör. `http://localhost:3000`) ve anahtarı girip **Bağlan**'a bas.
4. SRS'te GE 250 sayfasını aç.

Ayrıntılar: [`extensions/README.md`](extensions/README.md). SRS sayfasının yapısı değişirse sadece `srs-selectors.js` güncellenir.

## API

Bütün istekler `Authorization: Bearer <eklenti anahtarı>` başlığıyla yapılır. Anahtar yoksa ya da geçersizse yanıt `401` olur.

| Uç | Kim | Ne yapar |
|---|---|---|
| `GET /api/me` | herkes | Bağlı kullanıcıyı döner: `{ name, email, is_admin }` |
| `POST /api/srs_events` | admin | GE 250 etkinliklerini SRS id'sine göre ekler ya da günceller |
| `PUT /api/registrations` | öğrenci | SRS'teki kayıtların **tam listesi** ile senkronizasyon |
| `POST /api/registrations/check` | öğrenci | Tek bir SRS etkinliğinin durumunu sorar |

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

- `srs_ids` boş liste olabilir: bu, öğrencinin bütün kayıtlarını iptal ettiği anlamına gelir.
- `srs_ids` hiç gönderilmezse yanıt `400` olur ve hiçbir şey değişmez.
- Geçersiz etkinlik satırları `422` ile ve hangi `srs_id`'de olduğu belirtilerek döner; geçerli satırlar yine de kaydedilir.

## Proje yapısı

```text
src/
  app.js            Express uygulaması (testler de bunu kullanır)
  server.js         sunucu + hatırlatma servisi
  db.js             SQLite şeması, şifre hash'leme (scrypt), Bilkent mail kuralı
  routes/web.js     sayfalar: pano, detay, kayıt/giriş, profil
  routes/api.js     eklenti API'si
  reminders.js      zamanı gelen hatırlatmaları bir kez gönderir
  seed.js           örnek veri
views/              EJS şablonları
public/css/app.css  pano görünümü
extensions/admin    GE 250 listesini siteye aktaran eklenti
extensions/student  SRS kayıtlarını senkronize eden eklenti
test/               node:test testleri
```

## Test

```bash
npm test                                   # web, API ve uçtan uca akış testleri
node extensions/fixtures/check-parser.mjs  # SRS sayfası parser'ı (örnek sayfa üzerinde)
```

Uçtan uca test, demodaki akışın tamamını gerçek HTTP uçları üzerinden çalıştırır: admin aktarır, öğrenci kaydolur, profilden anahtarını alır, SRS senkronize olur, iptal edilen kayıt kalkar ve hatırlatma bir kez gider.

## Gizlilik ve güvenlik
- Eklentiler sadece `stars.bilkent.edu.tr/srs` altındaki GE 250 sayfasında çalışır. Şifre ya da çerez okumaz, kullanıcı adına tıklamaz veya kayıt yapmaz.
- Siteyle iletişim kişiye özel anahtarla yapılır. Admin işlemleri sunucuda ayrıca kontrol edilir.
- Şifreler `scrypt` ile hash'lenir. SRS'ten gelen metinler sayfada her zaman kaçışlanarak (escape) gösterilir.

## Yol haritası
- Okul duyuru maillerini **Gemini API** ile etkinliğe çevirmek
- E-posta ve SMS ile gerçek hatırlatma gönderimi (şu an hatırlatmalar sunucu konsoluna yazılıyor)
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
