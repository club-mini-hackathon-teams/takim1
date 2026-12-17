class User < ApplicationRecord
  # Bilkent department codes as listed on STARS (https://stars.bilkent.edu.tr/homepage/academic_units)
  DEPARTMENTS = %w[
    ctis thm
    arch comd fa gra iaed laud
    man
    econ hist ir pols psyc
    edu
    cs eee ie me
    amer hart trin elit phil edeb
    law
    mus thea
    chem math mbg phys
  ].freeze

  NAME_MAX_LENGTH = 50

  # Only Bilkent accounts: bilkent.edu.tr itself or a subdomain such as ug.bilkent.edu.tr
  BILKENT_EMAIL = /\A[^@\s]+@([a-z0-9-]+\.)?bilkent\.edu\.tr\z/
  ABOUT_MAX_LENGTH = 500

  has_secure_password
  has_secure_token :api_token

  has_many :listings, dependent: :destroy
  has_many :user_sessions, dependent: :destroy
  has_many :participations, dependent: :destroy
  has_many :joined_listings, through: :participations, source: :listing

  # Stored as the string itself (e.g. "computer_engineering"), not an integer.
  # validate: true turns an unknown value into a validation error instead of an ArgumentError.
  enum :department, DEPARTMENTS.index_with(&:itself), prefix: true, validate: { allow_nil: true }

  normalizes :name, with: ->(name) { name.squish }
  normalizes :email, with: ->(email) { email.strip.downcase }
  normalizes :about, with: ->(text) { text.gsub("\r\n", "\n") }

  validates :name, presence: true, length: { maximum: NAME_MAX_LENGTH }
  validates :email, presence: true, uniqueness: true, format: { with: URI::MailTo::EMAIL_REGEXP }
  validate :bilkent_email, if: -> { email.present? && email.match?(URI::MailTo::EMAIL_REGEXP) }
  validates :department, presence: true
  validates :about, length: { maximum: ABOUT_MAX_LENGTH }
  validates :activated, inclusion: { in: [ true, false ] }
  validates :average_rating, numericality: { greater_than_or_equal_to: 0, less_than_or_equal_to: 5 }

  private
    def bilkent_email
      errors.add(:email, :not_bilkent) unless email.match?(BILKENT_EMAIL)
    end
end
