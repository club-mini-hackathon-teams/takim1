require "rails_helper"

RSpec.describe Listing, type: :model do
  let(:user) { User.create!(name: "Owner", email: "owner@ug.bilkent.edu.tr", password: "secret123", department: "cs") }

  def build_listing(**attributes)
    user.listings.new(
      title: "Basketball at the dorms",
      description: "Looking for 4 more players.",
      category: "sports",
      starts_at: 1.day.from_now,
      ends_at: 1.day.from_now + 2.hours,
      **attributes
    )
  end

  it "is valid with the required fields and starts open" do
    listing = build_listing
    expect(listing).to be_valid
    expect(listing).to be_open
  end

  it "requires title, description, category and both times" do
    %i[title description category starts_at ends_at].each do |field|
      expect(build_listing(field => nil)).not_to be_valid, "expected #{field} to be required"
    end
  end

  it "limits title to 50, description to 250 and location to 100 characters" do
    expect(build_listing(title: "a" * 51)).not_to be_valid
    expect(build_listing(description: "a" * 251)).not_to be_valid
    expect(build_listing(location: "a" * 101)).not_to be_valid
  end

  it "defaults capacity to 5 and keeps it between 1 and 30" do
    expect(build_listing.capacity).to eq(5)
    expect(build_listing(capacity: 0)).not_to be_valid
    expect(build_listing(capacity: 31)).not_to be_valid
  end

  it "only accepts listed categories and statuses" do
    expect(build_listing(category: "astrology")).not_to be_valid
    expect(build_listing(status: "archived")).not_to be_valid
  end

  it "must end after it starts" do
    expect(build_listing(ends_at: 1.day.from_now - 1.hour)).not_to be_valid
  end

  it "is deleted together with its user" do
    build_listing.save!
    expect { user.destroy }.to change(Listing, :count).by(-1)
  end
end
