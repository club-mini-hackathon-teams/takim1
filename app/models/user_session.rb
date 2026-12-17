# A login. The browser holds a random token and only its digest is stored here.
# The token changes every 20 minutes; replaying a replaced one means it was copied, so the login ends.
class UserSession < ApplicationRecord
  ROTATE_EVERY = 20.minutes
  REPLACED_TOKEN_GRACE = 1.minute # Requests already on their way still carry the previous token
  REMEMBER_FOR = 30.days
  IDLE_LIMIT = 12.hours

  belongs_to :user

  attr_reader :token

  scope :expired, -> { where(expires_at: ..Time.current) }

  def self.start(user, remember:)
    user.user_sessions.expired.delete_all

    new(user:, remembered: remember, rotated_at: Time.current, expires_at: (remember ? REMEMBER_FOR : IDLE_LIMIT).from_now).tap do |session|
      session.assign_new_token
      session.save!
    end
  end

  def self.find_by_token(token)
    return if token.blank?

    digest = digest_of(token)
    session = find_by(token_digest: digest)
    return session.expires_at.future? ? session : session.tap(&:destroy) && nil if session

    replaced = find_by(previous_token_digest: digest)
    return if replaced.nil?
    return replaced if replaced.rotated_at > REPLACED_TOKEN_GRACE.ago && replaced.expires_at.future?

    replaced.destroy
    nil
  end

  def self.digest_of(token)
    Digest::SHA256.hexdigest(token)
  end

  # Returns true when a new token has to be sent to the browser.
  def rotate_if_due
    with_lock do
      next false if rotated_at > ROTATE_EVERY.ago

      self.previous_token_digest = token_digest
      assign_new_token
      self.rotated_at = Time.current
      self.expires_at = IDLE_LIMIT.from_now unless remembered?
      save!
      true
    end
  end

  def assign_new_token
    @token = SecureRandom.urlsafe_base64(32)
    self.token_digest = self.class.digest_of(@token)
  end
end
