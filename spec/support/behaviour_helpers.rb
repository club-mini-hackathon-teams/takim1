module BehaviourHelpers
  PASSWORD = "secret123"

  def create_user(name: "Ayşe Kaya", department: "cs")
    email = "#{name.parameterize}-#{SecureRandom.hex(3)}@ug.bilkent.edu.tr"
    User.create!(name:, department:, email:, password: PASSWORD)
  end

  def create_listing(owner: create_user(name: "İlan Sahibi"), starts_at: 1.day.from_now, ends_at: nil, **attributes)
    owner.listings.create!(
      title: "Basket maçı", description: "Oynayalım.", category: "sports",
      starts_at:, ends_at: ends_at || starts_at + 2.hours, **attributes
    )
  end

  def log_in(user)
    post login_path, params: { email: user.email, password: PASSWORD }
  end

  def page_for(path)
    get path
    response.body
  end

  # Only the board itself: the home page also pins a few listings above it
  def board_for(path)
    get path
    Nokogiri::HTML(response.body).at_css("#listings").text
  end

  def card_count
    Nokogiri::HTML(response.body).css("#listings .listing-card").size
  end
end

RSpec.configure { |config| config.include BehaviourHelpers }
