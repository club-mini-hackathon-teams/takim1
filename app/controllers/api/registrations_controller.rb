# The student extension sends the full list of GE 250 events the student is really registered for on SRS.
# Whatever is new gets joined (and a reminder); whatever disappeared (cancelled on SRS) gets left.
module Api
  class RegistrationsController < BaseController
    def update
      # An empty list is valid (everything was cancelled); a missing one is a broken request, so nothing changes
      return render json: { error: "srs_ids eksik" }, status: :bad_request unless params.key?(:srs_ids)

      srs_ids = Array(params.permit(srs_ids: [])[:srs_ids]).map(&:to_s).uniq
      registered = Listing.where(srs_id: srs_ids)
      synced = current_user.participations.where(listing: Listing.where.not(srs_id: nil))

      removed = synced.where.not(listing: registered).includes(:listing).map { |participation| participation.destroy.listing }
      added = registered.where.not(id: current_user.participations.select(:listing_id)).filter_map { |listing| join(listing) }

      render json: {
        added: added.map(&:srs_id),
        removed: removed.map(&:srs_id),
        unknown: srs_ids - registered.pluck(:srs_id)
      }
    end

    private
      def join(listing)
        participation = listing.add_participant(current_user)
        return unless participation.persisted?

        ReminderJob.set(wait_until: listing.starts_at - ReminderJob::LEAD_TIME).perform_later(participation.id)
        listing
      end
  end
end
