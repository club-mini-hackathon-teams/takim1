class Listing < ApplicationRecord
  CATEGORIES = %w[
    sports
    study
    project
    social
    games
    music
    arts
    travel
    volunteering
    other
  ].freeze

  TITLE_MAX_LENGTH = 50
  DESCRIPTION_MAX_LENGTH = 250
  LOCATION_MAX_LENGTH = 100

  belongs_to :user
  has_many :participations, dependent: :destroy
  has_many :participants, through: :participations, source: :user

  # Stored as the string itself (e.g. "sports"); validate: true turns an unknown value into a validation error.
  enum :category, CATEGORIES.index_with(&:itself), prefix: true, validate: { allow_nil: true }

  # 1 was "occupied" while listings had a capacity; it is no longer used
  enum :status, {
    open: 0,        # açık
    cancelled: 2,   # iptal
    completed: 3    # bitti
  }, validate: true

  # Groups are worked out from the status and the clock, so nothing has to update them over time.
  GROUPS = %w[active happening inactive].freeze

  scope :active, -> { open.where("starts_at > ?", Time.current) }
  scope :happening, -> { open.where("starts_at <= :now AND ends_at > :now", now: Time.current) }
  scope :inactive, -> { where(status: %i[cancelled completed]).or(where("ends_at <= ?", Time.current)) }
  scope :in_group, ->(group) { public_send(group) if GROUPS.include?(group) }
  scope :board_order, ->(group) { %w[inactive joined].include?(group) ? order(starts_at: :desc, id: :desc) : order(:starts_at, :id) }

  normalizes :description, with: ->(text) { text.gsub("\r\n", "\n") }

  validates :title, presence: true, length: { maximum: TITLE_MAX_LENGTH }
  validates :description, presence: true, length: { maximum: DESCRIPTION_MAX_LENGTH }
  validates :category, presence: true
  validates :starts_at, :ends_at, presence: true
  validates :location, length: { maximum: LOCATION_MAX_LENGTH }
  validates :late_join_allowed, inclusion: { in: [ true, false ] }
  validate :ends_after_starts

  # Creates or updates the listing for one GE 250 event read from SRS. Returns it, saved or with errors.
  def self.import_from_srs(owner, attributes)
    listing = find_or_initialize_by(srs_id: attributes[:srs_id].to_s.strip.presence)
    starts_at = Time.zone.parse(attributes[:starts_at].to_s)
    ends_at = Time.zone.parse(attributes[:ends_at].to_s) if attributes[:ends_at].present?

    listing.user ||= owner
    listing.category ||= "other"
    listing.assign_attributes(
      title: attributes[:title].to_s.squish.truncate(TITLE_MAX_LENGTH),
      description: attributes[:description].to_s.strip.presence&.truncate(DESCRIPTION_MAX_LENGTH) || "GE 250 etkinliği (SRS'ten aktarıldı).",
      location: attributes[:location].to_s.squish.truncate(LOCATION_MAX_LENGTH).presence,
      starts_at:,
      ends_at: ends_at || starts_at&.+(2.hours),
      late_join_allowed: true
    )
    listing.save
    listing
  end

  def ge250?
    srs_id.present?
  end

  def group
    return "inactive" if cancelled? || completed? || ends_at <= Time.current

    starts_at <= Time.current ? "happening" : "active"
  end

  def joinable?
    open? && accepts_new_people?
  end

  def leavable?
    group != "inactive"
  end

  def add_participant(user)
    participations.create(user:)
  end

  def remove_participant(user)
    return false unless leavable?

    participations.find_by(user:)&.destroy
    true
  end

  private
    def accepts_new_people?
      group == "active" || (group == "happening" && late_join_allowed?)
    end

    def ends_after_starts
      return if starts_at.blank? || ends_at.blank?

      errors.add(:ends_at, :before_start) if ends_at <= starts_at
    end
end
