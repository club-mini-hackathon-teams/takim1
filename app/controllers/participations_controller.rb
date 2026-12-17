class ParticipationsController < ApplicationController
  before_action :require_login
  before_action :set_listing

  def create
    participation = @listing.add_participant(current_user)

    respond_with_box error: participation.errors.full_messages.first, notice: t("flash.joined")
  end

  def destroy
    left = @listing.remove_participant(current_user)

    respond_with_box error: (t("flash.cannot_leave") unless left), notice: t("flash.left")
  end

  private
    def set_listing
      @listing = Listing.find(params[:listing_id])
    end

    # Turbo swaps only the box and the status stamp; without Turbo the page is loaded again.
    def respond_with_box(error:, notice:)
      respond_to do |format|
        format.turbo_stream do
          render turbo_stream: [
            turbo_stream.replace("participation_box", partial: "listings/participation_box", locals: { listing: @listing.reload, error: }),
            turbo_stream.replace("listing_stamp", partial: "listings/stamp", locals: { listing: @listing })
          ], status: (error ? :unprocessable_content : :ok)
        end
        format.html { redirect_to @listing, status: :see_other, **(error ? { alert: error } : { notice: }) }
      end
    end
end
