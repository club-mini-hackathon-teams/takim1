class Participation < ApplicationRecord
  belongs_to :user
  belongs_to :listing, counter_cache: true

  before_validation { self.listing_owner_id = listing&.user_id }

  validate :listing_accepts_user, on: :create

  after_destroy :reopen_listing

  private
    def listing_accepts_user
      if listing.user_id == user_id
        errors.add(:base, :own_listing)
      elsif listing.participants.exists?(user_id)
        errors.add(:base, :already_joined)
      elsif listing.occupied? || listing.full?
        errors.add(:base, :full)
      elsif !listing.joinable?
        errors.add(:base, :closed)
      end
    end

    # A deleted listing takes its seats with it, so there is nothing to reopen then
    def reopen_listing
      listing.reopen_if_seats_free unless destroyed_by_association&.foreign_key == "listing_id"
    end
end
