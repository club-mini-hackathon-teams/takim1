# Demo data for development. Safe to re-run: only the seed accounts below are replaced.
return if Rails.env.production?

Faker::Config.locale = "tr"
Faker::Config.random = Random.new(2026)

PASSWORD = "password123"
USER_COUNT = 12

LISTING_IDEAS = {
  "sports" => [ [ "Doğu kampüste basket maçı", "Birkaç kişi eksiğiz, her seviyeden gelebilirsin." ],
                [ "Sabah koşusu grubu", "Haftada iki gün kampüs turu atıyoruz, tempo rahat." ],
                [ "Halı saha için kaleci aranıyor", "Maç kurulu, bir kaleci bulursak tamamız." ] ],
  "study" => [ [ "CS 201 final çalışma grubu", "Eski sınavları birlikte çözüp eksiklerimizi kapatalım." ],
               [ "MATH 102 soru çözümü", "Integral konusunda zorlananlar için birlikte soru çözüyoruz." ],
               [ "Sessiz kütüphane buluşması", "Herkes kendi işine, molalarda birlikte kahve." ] ],
  "project" => [ [ "Hackathon için takım arıyorum", "Frontend bilen iki kişi arıyorum, fikir hazır." ],
                 [ "Mobil uygulama fikrine ortak", "Kampüs için ufak bir uygulama yapmak istiyorum." ] ],
  "social" => [ [ "Kampüste kahve molası", "Yeni insanlarla tanışmak isteyen herkes gelsin." ],
                [ "Yeni gelenler tanışma buluşması", "Bu dönem gelenler için rahat bir sohbet." ] ],
  "games" => [ [ "Masa oyunu akşamı", "Catan ve birkaç kısa oyun getiriyorum." ],
               [ "Satranç turnuvası", "Eğlencesine küçük bir turnuva yapıyoruz." ] ],
  "music" => [ [ "Akustik jam session", "Enstrümanını kapıp gel, ortak parça çalalım." ],
               [ "Grubumuza bas gitarist aranıyor", "Haftada bir prova yapan bir öğrenci grubuyuz." ] ],
  "arts" => [ [ "Karakalem çizim buluşması", "Malzemeni getir, birlikte çizelim." ],
              [ "Kampüste fotoğraf yürüyüşü", "Telefon kamerası bile yeterli, güzel kareler arıyoruz." ] ],
  "travel" => [ [ "Eymir yürüyüşü", "Hafta sonu sabahı göl çevresinde yürüyoruz." ],
                [ "Hafta sonu Beypazarı gezisi", "Araba paylaşıp günübirlik gidip geleceğiz." ] ],
  "volunteering" => [ [ "Kampüs kedilerine mama dağıtımı", "Beslenme noktalarını birlikte dolaşıyoruz." ],
                      [ "Kitap bağışı toplama", "Köy okulları için kitap topluyor ve ayırıyoruz." ] ],
  "other" => [ [ "Ankara'ya birlikte dönüş", "Kızılay yönüne taksi paylaşmak isteyen var mı?" ],
               [ "Bisiklet tamir atölyesi", "Basit bakımları birlikte öğrenelim." ] ]
}.freeze

LOCATIONS = [ "Doğu Kampüs spor salonu", "Kütüphane B katı", "Dorm 76 ortak alan", "Merkez Kampüs çimler",
              "Mithat Çoruh Amfi", "Bilkent Center", "Eymir Gölü", "FF Binası önü", nil ].freeze
INTERESTS = [ "basket", "masa oyunları", "kodlama", "fotoğrafçılık", "doğa yürüyüşü", "müzik", "sinema", "satranç" ].freeze

emails = (1..USER_COUNT).map { |number| format("ogrenci%02d@ug.bilkent.edu.tr", number) }
User.where(email: emails).destroy_all

admin = User.find_or_initialize_by(email: "admin@bilkent.edu.tr")
admin.update!(name: "GE 250 Admin", password: PASSWORD, department: "cs", activated: true, admin: true)

users = emails.map do |email|
  User.create!(
    name: Faker::Name.name.first(User::NAME_MAX_LENGTH),
    email: email,
    password: PASSWORD,
    department: Faker::Base.sample(User::DEPARTMENTS),
    about: "#{Faker::Base.sample(INTERESTS).capitalize} ve #{Faker::Base.sample(INTERESTS)} ile ilgileniyorum.",
    activated: true,
    average_rating: Faker::Boolean.boolean(true_ratio: 0.7) ? Faker::Number.between(from: 3.0, to: 5.0).round(1) : 0
  )
end

def seed_listing(user, category, idea, starts_at, status)
  user.listings.create!(
    title: idea.first,
    description: idea.last,
    category: category,
    starts_at: starts_at,
    ends_at: starts_at + Faker::Number.between(from: 2, to: 4).hours,
    location: Faker::Base.sample(LOCATIONS),
    status: status
  )
end

LISTING_IDEAS.each do |category, ideas|
  ideas.each do |idea|
    starts_at = Faker::Date.between(from: 1.day.from_now, to: 30.days.from_now).in_time_zone
      .change(hour: Faker::Number.between(from: 9, to: 20))
    seed_listing(Faker::Base.sample(users), category, idea, starts_at, :open)
  end
end

# Some students join the upcoming listings
Listing.where(user: users).active.find_each do |listing|
  users.sample(Faker::Number.between(from: 0, to: 4), random: Faker::Config.random).each { |user| listing.add_participant(user) }
end

# A few running, past and cancelled listings so every group has something in it
seed_listing(users.third, "study", LISTING_IDEAS["study"].last, 1.hour.ago, :open).update!(late_join_allowed: true)
seed_listing(users.fourth, "music", LISTING_IDEAS["music"].first, 30.minutes.ago, :open)
seed_listing(users.first, "sports", LISTING_IDEAS["sports"].first, 10.days.ago.change(hour: 18), :completed)
seed_listing(users.second, "games", LISTING_IDEAS["games"].first, 3.days.ago.change(hour: 20), :completed)
seed_listing(users.first, "social", LISTING_IDEAS["social"].first, 5.days.from_now.change(hour: 16), :cancelled)

puts "Seed tamam: #{User.count} kullanıcı, #{Listing.count} ilan. Giriş: #{emails.first} / #{PASSWORD}, admin: #{admin.email}"
