require "rails_helper"

RSpec.describe "Joining a listing", type: :request do
  let(:owner) { create_user(name: "İlan Sahibi") }
  let(:student) { create_user(name: "Katılan Öğrenci") }
  let(:listing) { create_listing(owner:) }

  def join(as:, target: listing)
    log_in(as)
    post listing_participation_path(target)
  end

  describe "joining" do
    it "gives the student a seat and lists them on the listing" do
      join(as: student)

      expect(page_for(listing_path(listing))).to include("Katılan Öğrenci", "1</strong> kişi katılıyor", "Ayrıl")
    end

    it "shows it on the student's own home page" do
      join(as: student)

      expect(page_for(root_path)).to include("Katıldıkların", listing.title)
    end

    it "collects everything the student joined under its own tab, even after it ends" do
      create_listing(owner:, title: "Katılmadığım ilan")
      join(as: student)

      joined_tab = board_for(root_path(group: "joined"))
      expect(joined_tab).to include(listing.title)
      expect(joined_tab).not_to include("Katılmadığım ilan")

      travel_to(3.days.from_now) do
        log_in(student)
        expect(board_for(root_path(group: "joined"))).to include(listing.title)
      end
    end

    it "pins only the upcoming listings the student joined on their notes" do
      create_listing(owner:, title: "Katılmadığım ilan")
      join(as: student)

      notes = Nokogiri::HTML(page_for(root_path)).at_css(".cork").text
      expect(notes).to include(listing.title)
      expect(notes).not_to include("Katılmadığım ilan")
    end

    it "does not give the same student two seats" do
      join(as: student)

      expect { post listing_participation_path(listing) }.not_to change(Participation, :count)
    end

    it "sends guests to the login page" do
      expect { post listing_participation_path(listing) }.not_to change(Participation, :count)
      expect(response).to redirect_to(login_path)
      expect(page_for(listing_path(listing))).to include("Katılmak için giriş yap")
    end

    it "does not let owners join their own listing" do
      join(as: owner)

      expect(Participation.where(listing:)).to be_empty
      expect(flash[:alert]).to eq("Kendi ilanına katılamazsın.")
      expect(page_for(listing_path(listing))).not_to include(">Katıl<", 'value="Katıl"')
    end

    it "refuses listings that are cancelled, already started or finished" do
      closed = [
        create_listing(owner:, status: :cancelled),
        create_listing(owner:, starts_at: 1.hour.ago, ends_at: 1.hour.from_now),
        create_listing(owner:, starts_at: 3.hours.ago, ends_at: 1.hour.ago)
      ]
      log_in(student)

      closed.each do |target|
        expect { post listing_participation_path(target) }.not_to change(Participation, :count)
      end
    end
  end

  describe "joining after the start" do
    let(:running) { create_listing(owner:, starts_at: 1.hour.ago, ends_at: 1.hour.from_now, late_join_allowed: true) }

    it "is possible only when the owner allowed it" do
      strict = create_listing(owner:, starts_at: 1.hour.ago, ends_at: 1.hour.from_now)
      log_in(student)

      expect { post listing_participation_path(strict) }.not_to change(Participation, :count)
      expect(flash[:alert]).to eq("Bu ilana artık katılınamıyor.")

      expect(page_for(listing_path(running))).to include("Katıl")
      expect { post listing_participation_path(running) }.to change(Participation, :count).by(1)
    end

    it "still respects the end time" do
      running # created now, so it has ended two hours later
      travel_to(2.hours.from_now) do
        log_in(create_user(name: "Çok Geç"))
        expect { post listing_participation_path(running) }.not_to change(Participation, :count)
      end
    end

    it "is off by default and set by the owner when posting" do
      log_in(owner)
      attributes = { title: "Maç", description: "Gelin.", category: "sports", starts_at: 1.day.from_now, ends_at: 1.day.from_now + 1.hour }

      post listings_path, params: { listing: attributes }
      expect(Listing.last.late_join_allowed).to be(false)

      post listings_path, params: { listing: attributes.merge(late_join_allowed: "1") }
      expect(Listing.last.late_join_allowed).to be(true)
    end
  end

  describe "without a seat limit" do
    it "lets everyone join and keeps the listing open" do
      5.times { |i| join(as: create_user(name: "Öğrenci #{i}")) }

      expect(listing.reload.participations_count).to eq(5)
      expect(listing).to be_open
      expect(page_for(listing_path(listing))).to include("5</strong> kişi katılıyor")
    end
  end

  describe "leaving" do
    it "frees the seat" do
      join(as: student)

      expect { delete listing_participation_path(listing) }.to change(Participation, :count).by(-1)
      expect(page_for(listing_path(listing))).to include("0</strong> kişi katılıyor")
    end

    it "is not possible after the listing has finished" do
      join(as: student)

      travel_to(3.days.from_now) do
        log_in(student)
        expect { delete listing_participation_path(listing) }.not_to change(Participation, :count)
      end
    end
  end

  it "updates only the participation box and status when the browser uses Turbo" do
    log_in(student)

    post listing_participation_path(listing), headers: { "Accept" => "text/vnd.turbo-stream.html" }

    expect(response.media_type).to eq("text/vnd.turbo-stream.html")
    expect(response.body).to include('target="participation_box"', 'target="listing_stamp"', "Katılan Öğrenci")
    expect(response.body).not_to include("<html")
  end

  it "removes everyone's seats when the owner deletes the listing" do
    join(as: student)
    log_in(owner)

    expect { delete listing_path(listing) }.to change(Participation, :count).by(-1)
    expect(Participation.where(listing_id: listing.id)).to be_empty
  end

  it "keeps seats correct when accounts or listings are deleted" do
    join(as: student)
    join(as: create_user(name: "İkinci Kişi"))

    expect { student.destroy }.to change(Participation, :count).by(-1)
    expect(listing.reload).to have_attributes(participations_count: 1, status: "open")

    expect { listing.destroy }.to change(Participation, :count).by(-1)
  end
end
