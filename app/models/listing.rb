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
  CAPACITY_RANGE = 1..30

  belongs_to :user
  has_many :participations, dependent: :destroy
  has_many :participants, through: :participations, source: :user

  # Stored as the string itself (e.g. "sports"); validate: true turns an unknown value into a validation error.
  enum :category, CATEGORIES.index_with(&:itself), prefix: true, validate: { allow_nil: true }

  enum :status, {
    open: 0,        # açık
    occupied: 1,    # dolu
    cancelled: 2,   # iptal
    completed: 3    # bitti
  }, validate: true

  # Groups are worked out from the status and the clock, so nothing has to update them over time.
  GROUPS = %w[active happening inactive].freeze

  scope :active, -> { where(status: %i[open occupied]).where("starts_at > ?", Time.current) }
  scope :happening, -> { where(status: %i[open occupied]).where("starts_at <= :now AND ends_at > :now", now: Time.current) }
  scope :inactive, -> { where(status: %i[cancelled completed]).or(where("ends_at <= ?", Time.current)) }
  scope :in_group, ->(group) { public_send(group) if GROUPS.include?(group) }
  scope :board_order, ->(group) { %w[inactive joined].include?(group) ? order(starts_at: :desc, id: :desc) : order(:starts_at, :id) }

  normalizes :description, with: ->(text) { text.gsub("\r\n", "\n") }

  validates :title, presence: true, length: { maximum: TITLE_MAX_LENGTH }
  validates :description, presence: true, length: { maximum: DESCRIPTION_MAX_LENGTH }
  validates :category, presence: true
  validates :starts_at, :ends_at, presence: true
  validates :location, length: { maximum: LOCATION_MAX_LENGTH }
  validates :capacity, numericality: { only_integer: true, in: CAPACITY_RANGE }
  validates :late_join_allowed, inclusion: { in: [ true, false ] }
  validate :ends_after_starts
  validate :seats_fit_participants, on: :update

  def group
    return "inactive" if cancelled? || completed? || ends_at <= Time.current

    starts_at <= Time.current ? "happening" : "active"
  end

  def full?
    participations_count >= capacity
  end

  def joinable?
    open? && accepts_new_people?
  end

  def leavable?
    group != "inactive"
  end

  # The row lock makes people wait their turn, so two students can't take the last seat together.
  def add_participant(user)
    with_lock do
      participation = participations.create(user:)
      update!(status: :occupied) if participation.persisted? && reload.full?
      participation
    end
  end

  def remove_participant(user)
    return false unless leavable?

    with_lock { participations.find_by(user:)&.destroy }
    true
  end

  def reopen_if_seats_free
    reload
    update!(status: :open) if occupied? && !full? && accepts_new_people?
  end

  private
    def accepts_new_people?
      group == "active" || (group == "happening" && late_join_allowed?)
    end

    def seats_fit_participants
      errors.add(:capacity, :below_participants, count: participations_count) if capacity.to_i < participations_count
      errors.add(:status, :full) if open? && capacity.to_i <= participations_count && participations_count.positive?
    end

    def ends_after_starts
      return if starts_at.blank? || ends_at.blank?

      errors.add(:ends_at, :before_start) if ends_at <= starts_at
    end
end
