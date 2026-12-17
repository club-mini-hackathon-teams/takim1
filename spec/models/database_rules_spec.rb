require "rails_helper"

# The last line of defense: these writes skip the models on purpose.
RSpec.describe "Database rules" do
  let!(:owner) { create_user(name: "İlan Sahibi") }
  let!(:student) { create_user(name: "Öğrenci") }
  let!(:listing) { create_listing(owner:, capacity: 2) }

  def expect_refused(rule)
    expect { ActiveRecord::Base.transaction(requires_new: true) { yield } }
      .to raise_error(ActiveRecord::StatementInvalid), "expected the database to refuse: #{rule}"
  end

  def insert_seat(user_id:, listing_owner_id:)
    Participation.insert!({ user_id:, listing_id: listing.id, listing_owner_id: })
  end

  it "refuses invalid users" do
    {
      "blank name" => { name: "   " }, "long name" => { name: "a" * 51 },
      "malformed email" => { email: "not-an-email" },
      "unlisted department" => { department: "astrology" }, "long about" => { about: "a" * 501 },
      "rating above 5" => { average_rating: 5.1 }, "rating below 0" => { average_rating: -0.1 }
    }.each { |rule, change| expect_refused(rule) { student.update_columns(change) } }

    # Raw SQL, because the model would lowercase it before it reached the database
    expect_refused("uppercase email") { User.connection.execute("UPDATE users SET email = 'AYSE@X.CO' WHERE id = #{student.id}") }
  end

  it "refuses invalid listings" do
    {
      "blank title" => { title: " " }, "long title" => { title: "a" * 51 },
      "blank description" => { description: " " }, "long description" => { description: "a" * 251 },
      "long location" => { location: "a" * 101 }, "unlisted category" => { category: "astrology" },
      "unlisted status" => { status: 9 }, "capacity above 30" => { capacity: 31 }, "capacity below 1" => { capacity: 0 },
      "end before start" => { ends_at: listing.starts_at - 1.hour }, "more seats than capacity" => { participations_count: 3 },
      "no late join choice" => { late_join_allowed: nil }
    }.each { |rule, change| expect_refused(rule) { listing.update_columns(change) } }
  end

  it "refuses invalid logins" do
    now = Time.current
    session = { user_id: student.id, token_digest: "a", rotated_at: now, expires_at: now + 1.hour, created_at: now, updated_at: now }
    UserSession.insert!(session)

    expect_refused("a duplicate token") { UserSession.insert!(session) }
    expect_refused("expiring before rotation") { UserSession.insert!(session.merge(token_digest: "b", expires_at: now - 1.hour)) }
    expect_refused("a missing token") { UserSession.insert!(session.merge(token_digest: nil)) }
  end

  it "refuses seats that break the joining rules" do
    insert_seat(user_id: student.id, listing_owner_id: owner.id)

    expect_refused("a second seat") { insert_seat(user_id: student.id, listing_owner_id: owner.id) }
    expect_refused("the owner's own seat") { insert_seat(user_id: owner.id, listing_owner_id: owner.id) }
    expect_refused("a false owner") { insert_seat(user_id: owner.id, listing_owner_id: student.id) }
  end
end
