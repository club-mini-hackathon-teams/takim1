require "rails_helper"

RSpec.describe "Listings", type: :request do
  let(:owner) { create_user(name: "Ayşe Kaya", department: "cs") }
  let(:attributes) do
    { title: "Masa oyunu", description: "Gelin.", category: "games", starts_at: 1.day.from_now, ends_at: 1.day.from_now + 1.hour, capacity: 5 }
  end

  describe "posting" do
    it "sends guests to the login page and creates nothing" do
      expect { post listings_path, params: { listing: attributes } }.not_to change(Listing, :count)
      expect(response).to redirect_to(login_path)
    end

    it "publishes the listing under the author's name and department, always starting open" do
      log_in(owner)

      post listings_path, params: { listing: attributes.merge(status: "completed") }

      listing = Listing.last
      expect(listing).to be_open
      expect(page_for(listing_path(listing))).to include("Masa oyunu", owner.name, "CS")
    end

    it "keeps the author on the form with an explanation when it is invalid" do
      log_in(owner)

      expect { post listings_path, params: { listing: attributes.merge(title: "", ends_at: 2.days.ago) } }
        .not_to change(Listing, :count)

      expect(response).to have_http_status(:unprocessable_content)
      expect(response.body).to include("Başlık boş bırakılamaz", "Bitiş başlangıçtan sonra olmalı")
    end
  end

  describe "managing" do
    let!(:listing) { create_listing(owner:) }

    it "lets the owner edit and delete" do
      log_in(owner)

      patch listing_path(listing), params: { listing: { title: "Yeni başlık" } }
      expect(listing.reload.title).to eq("Yeni başlık")

      expect { delete listing_path(listing) }.to change(Listing, :count).by(-1)
    end

    it "hides other people's listings from edit, update and delete" do
      log_in(create_user(name: "Başka Biri"))

      expect(page_for(listing_path(listing))).not_to include("Düzenle")

      get edit_listing_path(listing)
      expect(response).to have_http_status(:not_found)

      patch listing_path(listing), params: { listing: { title: "Ele geçirildi" } }
      expect(response).to have_http_status(:not_found)

      delete listing_path(listing)
      expect(response).to have_http_status(:not_found)
      expect(listing.reload.title).to eq("Basket maçı")
    end
  end

  describe "the board" do
    before do
      create_listing(title: "Yaklaşan")
      create_listing(title: "Devam eden", starts_at: 1.hour.ago, ends_at: 1.hour.from_now)
      create_listing(title: "Süresi geçen", starts_at: 3.hours.ago, ends_at: 1.hour.ago)
      create_listing(title: "İptal edilen", status: :cancelled)
    end

    it "groups listings into active, happening and inactive" do
      active = board_for(root_path)
      expect(active).to include("Yaklaşan")
      expect(active).not_to include("Devam eden", "Süresi geçen", "İptal edilen")

      happening = board_for(root_path(group: "happening"))
      expect(happening).to include("Devam eden")
      expect(happening).not_to include("Yaklaşan", "Süresi geçen", "İptal edilen")

      inactive = board_for(root_path(group: "inactive"))
      expect(inactive).to include("Süresi geçen", "İptal edilen")
      expect(inactive).not_to include("Yaklaşan", "Devam eden")
    end

    it "moves a listing to the next group when its time comes" do
      expect(board_for(root_path)).to include("Yaklaşan")

      travel_to(1.day.from_now + 1.hour) do
        expect(board_for(root_path(group: "happening"))).to include("Yaklaşan")
      end
      travel_to(2.days.from_now) do
        expect(board_for(root_path(group: "inactive"))).to include("Yaklaşan")
      end
    end

    it "lists upcoming listings with the least time left first" do
      create_listing(title: "Gelecek ay", starts_at: 30.days.from_now)
      create_listing(title: "İki saat sonra", starts_at: 2.hours.from_now)

      board = board_for(root_path)
      expect(board.index("İki saat sonra")).to be < board.index("Yaklaşan")
      expect(board.index("Yaklaşan")).to be < board.index("Gelecek ay")

      notes = Nokogiri::HTML(page_for(root_path)).css(".cork .flyer__title").map(&:text)
      expect(notes.first).to eq("İki saat sonra")
    end

    it "says how long is left until upcoming listings start" do
      create_listing(title: "Üç gün sonra", starts_at: 3.days.from_now)
      create_listing(title: "Yarınki", starts_at: 1.day.from_now)

      expect(board_for(root_path)).to include("3 gün kaldı", "Yarın")
      expect(board_for(root_path(group: "happening"))).not_to include("kaldı")
    end

    it "filters by category and ignores unknown ones" do
      create_listing(title: "Ders çalışma", category: "study")

      filtered = board_for(root_path(category: "study"))
      expect(filtered).to include("Ders çalışma")
      expect(filtered).not_to include("Yaklaşan")

      expect(board_for(root_path(category: "uydurma"))).to include("Yaklaşan", "Ders çalışma")
    end

    it "shows twelve listings per page and the rest on the next page" do
      owner_of_many = create_user(name: "Çok İlanlı")
      12.times { |number| create_listing(owner: owner_of_many, title: "Toplu #{number}") }

      get root_path
      expect(card_count).to eq(12)

      get root_path(page: 2)
      expect(card_count).to eq(1)
    end
  end

  describe "the home page" do
    it "introduces the site to guests and gives members their own page" do
      create_listing(title: "Bölüm etkinliği", owner: create_user(name: "Bölüm Arkadaşı", department: "cs"))

      guest_home = page_for(root_path)
      expect(guest_home).to include("Hoş geldin!")
      expect(guest_home).not_to include("Panoda sana da yer var")
      expect(guest_home).not_to include("Merhaba")

      log_in(owner)
      member_home = page_for(root_path)
      expect(member_home).to include("Merhaba, #{owner.name}", "CS bölümünden ilanlar", "Bölüm etkinliği")
      expect(member_home).not_to include("Hoş geldin!")
      expect(Nokogiri::HTML(member_home).at_css(".cork").text).not_to include("Bölüm etkinliği")
    end
  end
end
