class ApplicationController < ActionController::Base
  include Pagy::Method

  # Only allow modern browsers supporting webp images, web push, badges, import maps, CSS nesting, and CSS :has.
  allow_browser versions: :modern

  # Changes to the importmap will invalidate the etag for HTML responses
  stale_when_importmap_changes

  before_action :resume_session

  helper_method :current_user, :logged_in?

  private
    def current_user
      @user_session&.user
    end

    def logged_in?
      current_user.present?
    end

    # Picks the login up from its cookie and swaps the token when it is due.
    def resume_session
      token = cookies.encrypted[:session_token]
      @user_session = UserSession.find_by_token(token)

      if @user_session
        write_session_cookie if @user_session.rotate_if_due
      elsif token
        cookies.delete(:session_token)
      end
    end

    def start_session(user, remember: false)
      reset_session
      @user_session = UserSession.start(user, remember:)
      write_session_cookie
    end

    def end_session
      @user_session&.destroy
      @user_session = nil
      cookies.delete(:session_token)
      reset_session
    end

    # Without an expiry the browser drops the cookie when it closes
    def write_session_cookie
      cookies.encrypted[:session_token] = {
        value: @user_session.token,
        expires: (@user_session.expires_at if @user_session.remembered?),
        httponly: true,
        secure: Rails.env.production?,
        same_site: :lax
      }
    end

    def require_login
      redirect_to login_path, alert: t("flash.login_required"), status: :see_other unless logged_in?
    end

    # Filled in with one page of a group; OFFSET and LIMIT happen in the database through pagy.
    def load_listing_board(listings, joined_tab: false)
      Pagy::I18n.locale = "tr"
      @groups = joined_tab && logged_in? ? [ *Listing::GROUPS, "joined" ] : Listing::GROUPS
      @group = params[:group].presence_in(@groups) || "active"
      @group_counts = @groups.index_with { |group| listings_in_group(listings, group).count }
      @pagy, @listings = pagy(:offset, listings_in_group(listings, @group).board_order(@group), limit: 12)
    end

    def listings_in_group(listings, group)
      return listings.where(id: current_user.participations.select(:listing_id)) if group == "joined"

      listings.in_group(group)
    end

    # Swaps only the form on validation errors; browsers without Turbo get the whole page back.
    def render_form_errors(view, partial:, **locals)
      respond_to do |format|
        format.turbo_stream do
          render turbo_stream: turbo_stream.replace("main_form", partial:, locals:), status: :unprocessable_content
        end
        format.html { render view, status: :unprocessable_content }
      end
    end
end
