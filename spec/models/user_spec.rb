require "rails_helper"

RSpec.describe User, type: :model do
  def build_user(**attributes)
    User.new(name: "Test User", email: "new@ug.bilkent.edu.tr", password: "secret123", department: "phys", **attributes)
  end

  it "is valid with the required fields" do
    expect(build_user).to be_valid
  end

  describe "email" do
    it "accepts only Bilkent addresses" do
      expect(build_user(email: "ayse@ug.bilkent.edu.tr")).to be_valid
      expect(build_user(email: "hoca@bilkent.edu.tr")).to be_valid
      expect(build_user(email: "ayse@gmail.com").tap(&:valid?).errors[:email]).to include(a_string_including("Bilkent adresi olmalı"))
      expect(build_user(email: "ayse@bilkent.edu.tr.evil.com")).not_to be_valid
      expect(build_user(email: "ayse@notbilkent.edu.tr")).not_to be_valid
    end

    it "is required and must be well-formed" do
      expect(build_user(email: "")).not_to be_valid
      expect(build_user(email: "not-an-email")).not_to be_valid
    end

    it "is unique regardless of case" do
      build_user(email: "taken@ug.bilkent.edu.tr").save!
      expect(build_user(email: " TAKEN@ug.bilkent.edu.tr ")).not_to be_valid
    end
  end

  describe "department" do
    it "only accepts a listed code" do
      expect(build_user(department: nil)).not_to be_valid
      expect(build_user(department: "computer_engineering")).not_to be_valid
    end
  end

  it "limits about to 500 characters" do
    expect(build_user(about: "a" * 500)).to be_valid
    expect(build_user(about: "a" * 501)).not_to be_valid
  end

  it "keeps average_rating between 0 and 5" do
    expect(build_user(average_rating: -0.1)).not_to be_valid
    expect(build_user(average_rating: 5.1)).not_to be_valid
  end
end
