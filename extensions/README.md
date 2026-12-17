# Bilkent Activities – Chrome eklentileri

İki küçük Manifest V3 eklentisi (düz JavaScript, derleme adımı ve bağımlılık yok).

| Klasör | Ad | Kim için |
| --- | --- | --- |
| `admin/` | Bilkent Activities – GE 250 Admin | Site yöneticileri |
| `student/` | Bilkent Activities – GE 250 Hatırlatıcı | Öğrenciler |

## Ne yapıyorlar?

**Admin eklentisi.** SRS'te (https://stars.bilkent.edu.tr/srs/) GE 250 sayfasını açtığınızda sayfadaki etkinlik tablosunu okur. Sağ altta "N GE 250 etkinliği bulundu" panelini gösterir. **Siteye aktar** düğmesi etkinlikleri `POST /api/srs_events` ile siteye ekler ya da günceller. Popup'taki **Otomatik aktar** seçeneği açıksa aktarım sayfa açılınca kendiliğinden yapılır. Aktarım yalnızca yönetici hesaplarıyla çalışır.

**Öğrenci eklentisi (Hatırlatıcı).** GE 250 sayfası her açıldığında ve sayfa değiştiğinde (1 sn gecikmeyle) kayıtlı olduğunuz etkinliklerin tam listesini okur. Listeyi `PUT /api/registrations` ile siteye gönderir; site de bu etkinlikler için hatırlatma kurar. Eklenen ve kaldırılan hatırlatmalar sayfada küçük bir bildirimle (toast) ve Chrome bildirimiyle gösterilir. Register/Cancel'a basıp onay penceresinde OK dediğinizde hemen "Kayıt gönderildi, SRS sonucu bekleniyor…" yazar. SRS "etkinlik dolu" uyarısı verirse "Etkinlik dolu, hatırlatma kurulmadı." yazar. Neyin doğru olduğuna her zaman sayfadaki kayıt listesi karar verir. Popup'taki **Şimdi senkronize et** düğmesi senkronizasyonu elle başlatır.

## Kurulum

1. Chrome'da `chrome://extensions` adresini açın.
2. Sağ üstten **Geliştirici modu**nu açın.
3. **Paketlenmemiş öğe yükle**'ye tıklayın ve `extensions/student` (yöneticiyseniz `extensions/admin`) klasörünü seçin.
4. Eklenti simgesine tıklayın. **Site adresi**ni girin (varsayılan `http://localhost:3000`). `https://` ile başlayan başka bir adres girerseniz Chrome o adres için izin ister.
5. **Token**'ı girip **Bağlan**'a basın. "Bağlı: Adınız" yazısını görmelisiniz.

### Token nasıl alınır?
Bilkent Activities sitesinde giriş yapın, **profil sayfanıza** gidin ve oradaki API token'ını kopyalayın. Token yalnızca bu tarayıcıda (`chrome.storage.local`) saklanır.

## Gizlilik

- Eklentiler yalnızca `stars.bilkent.edu.tr/srs/` altındaki **GE 250 sayfasında** çalışır. Sayfa metninde "GE 250" yoksa hiçbir şey yapmaz.
- **Çerezleri ve şifreleri hiçbir zaman okumaz.** `cookies` izni yoktur.
- **Sizin yerinize hiçbir zaman tıklamaz, kayıt yapmaz veya kayıt iptal etmez.** Öğrenci eklentisi `confirm()` ve `alert()` pencerelerini yalnızca *izler*. Pencereler aynen gösterilir ve cevabınız değiştirilmez.
- Siteye yalnızca etkinlik bilgileri (admin) ya da kayıtlı olduğunuz etkinliklerin SRS kimlikleri (öğrenci) gönderilir.

## SRS sayfası değişirse

**SRS sayfası değişirse sadece `srs-selectors.js`'i güncelleyin.** Tüm DOM seçicileri ve ayrıştırma bu dosyadadır. Dosya iki klasörde de aynıdır; değiştirdiğinizde iki kopyayı da güncelleyin. `SELECTORS` nesnesinde şunlar var: satır seçicisi, hücre seçicileri, kimlik (id) öznitelikleri, Register/Cancel düğme metinleri, "Kayıtlı" metni, "kayıtlarım" kapsayıcısı ve "dolu" uyarı metni.

Test: `node extensions/fixtures/check-parser.mjs` komutu ayrıştırıcıyı `fixtures/ge250-sample.html` örnek sayfasıyla dener.
