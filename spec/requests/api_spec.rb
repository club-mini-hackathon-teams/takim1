require "rails_helper"

RSpec.describe "Extension API", type: :request do
  include ActiveJob::TestHelper

  let(:admin) { create_user(name: "Admin").tap { |user| user.update!(admin: true) } }
  let(:student) { create_user(name: "Öğrenci") }
  let(:event) { { srs_id: "GE-101", title: "Kariyer Günleri", location: "Spor Salonu", starts_at: 2.days.from_now.iso8601 } }

  def auth(user) = { "Authorization" => "Bearer #{user.api_token}" }

  def import(*events, as: admin)
    post api_srs_events_path, params: { events: }, headers: auth(as), as: :json
  end

  def sync(*srs_ids, as: student)
    put api_registrations_path, params: { srs_ids: }, headers: auth(as), as: :json
  end

  describe "importing GE 250 events" do
    it "creates them once and updates them on the next feed" do
      expect { import(event) }.to change(Listing, :count).by(1)
      expect { import(event.merge(title: "Kariyer Günleri 2026")) }.not_to change(Listing, :count)

      listing = Listing.find_by!(srs_id: "GE-101")
      expect(listing.title).to eq("Kariyer Günleri 2026")
      expect(listing.ends_at).to eq(listing.starts_at + 2.hours)
      expect(listing).to be_ge250
    end

    it "is only for admins and needs a valid token" do
      import(event, as: student)
      expect(response).to have_http_status(:forbidden)

      post api_srs_events_path, params: { events: [ event ] }, headers: { "Authorization" => "Bearer wrong" }, as: :json
      expect(response).to have_http_status(:unauthorized)
      expect(Listing.count).to eq(0)
    end

    it "reports events it could not save" do
      import(event.merge(starts_at: ""))

      expect(response).to have_http_status(:unprocessable_content)
      expect(response.parsed_body["errors"].first["srs_id"]).to eq("GE-101")
    end
  end

  describe "syncing a student's SRS registrations" do
    before { import(event, event.merge(srs_id: "GE-102", title: "Konser")) }

    it "joins new registrations, schedules a reminder and leaves cancelled ones" do
      expect { sync("GE-101", "GE-102", "GE-999") }.to change(student.participations, :count).by(2)
        .and have_enqueued_job(ReminderJob).exactly(2).times
      expect(response.parsed_body).to include("added" => %w[GE-101 GE-102], "unknown" => %w[GE-999])

      expect { sync("GE-102") }.to change(student.participations, :count).by(-1)
      expect(response.parsed_body["removed"]).to eq(%w[GE-101])

      expect { sync("GE-102") }.not_to change(student.participations, :count)
    end

    it "changes nothing when the list is missing" do
      sync("GE-101")
      put api_registrations_path, params: {}, headers: auth(student), as: :json

      expect(response).to have_http_status(:bad_request)
      expect(student.participations.count).to eq(1)
    end

    it "emails the reminder only if the student is still registered" do
      sync("GE-101")
      participation = student.participations.last

      expect { ReminderJob.perform_now(participation.id) }.to change(ActionMailer::Base.deliveries, :count).by(1)
      expect(ActionMailer::Base.deliveries.last.subject).to include("Kariyer Günleri")

      sync
      expect { ReminderJob.perform_now(participation.id) }.not_to change(ActionMailer::Base.deliveries, :count)
    end
  end

  it "shows students their extension token on their own profile only" do
    log_in(student)
    expect(page_for(user_path(student))).to include(student.reload.api_token)
    expect(page_for(user_path(admin))).not_to include(admin.api_token)
  end
end
