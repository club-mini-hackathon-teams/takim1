# GE250 Hatırlatıcı

SRS'de GE250/251 etkinliğine **Register** olunca etkinliğin saatini okur, 3 saat önce Bilkent mailine hatırlatma gönderir.

## Nasıl çalışır?

```
SRS sayfası ──> extension/ (Chrome) ──> mail-servisi/ (Google Apps Script) ──> Bilkent maili
```

- Register'a basılınca satırdaki etkinlik not edilir. Kaydın gerçekten oluştuğu, sonraki sayfadaki "Registered Activities" tablosundan doğrulanır.
- Eklenti her seferinde güncel rezervasyon listesinin tamamını gönderir. Listeden çıkan etkinliğin hatırlatması silinir, bu yüzden iptalden sonra GE250 sayfası bir kez açılmalıdır.
- Servis 5 dakikada bir kontrol eder, bilgisayar kapalıyken de çalışır.

| Dosya | Görevi |
|---|---|
| `extension/parser.js` | SRS tablolarını okur. SRS'nin yapısı değişirse buraya bak. |
| `extension/content.js` | Register tıklamasını yakalar, sayfada sonucu gösterir |
| `extension/background.js` | Mail servisiyle konuşur, hata olursa yeniden dener |
| `extension/popup.html`, `popup.js` | Mail girişi, doğrulama kodu, etkinlik listesi |
| `extension/demo.html`, `demo.js` | Sahte etkinlikli deneme sayfası |
| `extension/config.js` | Mail servisinin adresi |
| `mail-servisi/Kod.gs` | Kod doğrulama, kayıt ve mail gönderme |

## Geliştirme

1. `chrome://extensions` > **Geliştirici modu** > **Paketlenmemiş öğe yükle** > `browser-extension/extension` klasörü.
2. Kodu değiştirince eklentiyi aynı sayfadan, ardından SRS sekmesini yenile.
3. Testler (Node.js 20+ gerekir, SRS'ye bağlanmaz ve mail göndermez):

```
cd browser-extension
npm install
npm test
```

Eklenti için Docker gerekmez.

## Demo

SRS'ye girmeden denemek için eklenti penceresinden **Demo sayfasını aç**'a bas. Etkinlikler uydurma, mail gerçektir. Saatler demo açıldığı ana göre üretilir.
Mail için 5 dakika beklemek istemezsen servisi kuran kişi Apps Script'te `hatirlat` fonksiyonunu elle çalıştırabilir.

## Mail servisi (takımdan bir kişi, bir kez)

1. https://script.google.com > **Yeni proje**. Hazır kodu sil, `mail-servisi/Kod.gs` içeriğini yapıştır, kaydet.
2. `kurulum` fonksiyonunu **Çalıştır**, izinleri ver.
3. Mail gidiyor mu diye `DENEME_MAILI` değerine kendi mailini yazıp `deneme` fonksiyonunu çalıştır.
4. **Dağıt > Yeni dağıtım > Web uygulaması**. Çalıştıran: **Ben**, erişim: **Herkes**.
5. `/exec` ile biten adresi `extension/config.js` içine yaz ve commit'le; takım aynı servisi kullanır.

`Kod.gs` değişince Apps Script'e de yapıştırıp **Dağıtımları yönet > Düzenle > Yeni sürüm** ile yayınla. Push etmek servisi güncellemez.

## Bilinen sınırlar

- Gerçek SRS kaydıyla henüz denenmedi.
- Mailler servisi kuran kişinin Gmail hesabından gider ve o hesabın günlük gönderim sınırına tabidir.

Repoya şifre, öğrenci bilgisi veya kişisel mail adresi koyma.
