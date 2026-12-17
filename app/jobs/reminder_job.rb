# Sends the reminder shortly before the event, unless the student cancelled in the meantime.
class ReminderJob < ApplicationJob
  LEAD_TIME = 1.hour

  def perform(participation_id)
    participation = Participation.includes(:user, :listing).find_by(id: participation_id)
    return if participation.nil? || participation.listing.group == "inactive"

    ReminderMailer.with(participation:).upcoming.deliver_now
  end
end
