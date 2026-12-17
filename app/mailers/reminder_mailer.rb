class ReminderMailer < ApplicationMailer
  helper :application

  def upcoming
    @participation = params[:participation]
    @listing = @participation.listing
    mail to: @participation.user.email, subject: "Hatırlatma: #{@listing.title} yaklaşıyor"
  end
end
