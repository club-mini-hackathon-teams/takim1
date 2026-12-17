# The admin extension reads the GE 250 list on SRS and sends it here; each event becomes (or updates) a listing.
module Api
  class SrsEventsController < BaseController
    before_action :require_admin

    def create
      results = event_params.map { |attributes| Listing.import_from_srs(current_user, attributes) }
      saved, failed = results.partition(&:persisted?)

      render json: {
        imported: saved.size,
        events: saved.map { |listing| { srs_id: listing.srs_id, id: listing.id } },
        errors: failed.map { |listing| { srs_id: listing.srs_id, messages: listing.errors.full_messages } }
      }, status: (failed.empty? ? :ok : :unprocessable_content)
    end

    private
      def event_params
        params.expect(events: [ %i[srs_id title description location starts_at ends_at] ])
      end
  end
end
