class Participation < ApplicationRecord
  belongs_to :user
  belongs_to :listing, counter_cache: true

  before_validation { self.listing_owner_id = listing&.user_id }

  validate :listing_accepts_user, on: :create

  private
    def listing_accepts_user
      if listing.user_id == user_id
        errors.add(:base, :own_listing)
      elsif listing.participants.exists?(user_id)
        errors.add(:base, :already_joined)
      elsif !listing.joinable?
        errors.add(:base, :closed)
      end
    end
end
