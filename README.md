# Bilkent Activities

Bilkent öğrencilerine yönelik etkinlik uygulaması için Rails 8 başlangıç şablonu.

## Gereksinim

Sadece [Docker](https://docs.docker.com/get-docker/) (Docker Compose dahil). Bilgisayarda Ruby veya PostgreSQL kurulu olması gerekmez.

Sürümler: Ruby 4.0.9, Rails 8.1.4, PostgreSQL 18.6.

## Kurulum

```sh
git clone https://github.com/akifnar/activity-board.git
cd activity-board
cp .env.example .env
docker compose up --build
```

Uygulama http://localhost:3000 adresinde açılır. Container her başladığında veritabanı `bin/rails db:prepare` ile otomatik hazırlanır.

## Sık kullanılan komutlar

`docker compose up` açıkken başka bir terminalde:

```sh
docker compose exec web bin/rails console      # Rails konsolu
docker compose exec web bundle exec rspec      # Testleri çalıştır
docker compose exec web bin/rails db:migrate   # Migration'ları uygula
docker compose exec web bin/rails db:seed      # Örnek kullanıcı ve ilanları yenile (şifre: password123)
docker compose exec web bundle install         # Gemfile değişince gem'leri kur
```

Durdurmak için `Ctrl+C` veya `docker compose down`.

## Sorun giderme

- **3000 portu dolu:** Portu kullanan diğer uygulamayı kapatın ya da `docker-compose.yml` içinde `"3000:3000"` satırını örn. `"3001:3000"` yapıp http://localhost:3001 adresini kullanın.
- **Veritabanını sıfırlama:** `docker compose exec web bin/rails db:reset` veya her şeyi silip baştan başlamak için `docker compose down -v && docker compose up --build` (veritabanı ve gem volume'leri silinir).
- **Gem bulunamadı hatası:** `docker compose exec web bundle install` çalıştırın ya da `docker compose up --build` ile yeniden başlatın.

## GE250 Hatırlatıcı (Chrome eklentisi)

SRS'de kayıt olunan GE250/251 etkinliklerini 3 saat önce maille hatırlatır. Rails uygulamasından bağımsız çalışır; kurulum ve geliştirme: [browser-extension/README.md](browser-extension/README.md).
