class ListingsController < ApplicationController
  before_action :require_login, except: %i[index show]
  before_action :set_own_listing, only: %i[edit update destroy]

  def index
    @category = params[:category].presence_in(Listing::CATEGORIES)
    listings = Listing.includes(:user)
    listings = listings.where(category: @category) if @category
    load_listing_board(listings, joined_tab: true)

    if logged_in?
      load_dashboard
      render :dashboard
    else
      @pinned_listings = Listing.active.order(:starts_at, :id).limit(3)
    end
  end

  def show
    @listing = Listing.includes(:user).find(params[:id])
  end

  def new
    @listing = current_user.listings.new
  end

  def create
    @listing = current_user.listings.new(listing_params)

    if @listing.save
      redirect_to @listing, notice: t("flash.listing_created"), status: :see_other
    else
      render_form_errors :new, partial: "listings/form", listing: @listing
    end
  end

  def edit
  end

  def update
    if @listing.update(listing_params)
      redirect_to @listing, notice: t("flash.listing_updated"), status: :see_other
    else
      render_form_errors :edit, partial: "listings/form", listing: @listing
    end
  end

  def destroy
    @listing.destroy!
    redirect_to root_path, notice: t("flash.listing_deleted"), status: :see_other
  end

  private
    def load_dashboard
      upcoming = Listing.active.includes(:user).order(:starts_at, :id)

      # The notes are personal: only what this student has joined
      @pinned_listings = current_user.joined_listings.active.order(:starts_at, :id).limit(3)
      @happening_count = Listing.happening.count
      @active_count = Listing.active.count
      @my_active_count = current_user.listings.active.count
      @joined_count = current_user.joined_listings.active.or(current_user.joined_listings.happening).count
      @joined_listings = current_user.joined_listings.active.or(current_user.joined_listings.happening)
        .includes(:user).order(:starts_at, :id).limit(3)
      @my_listings = upcoming.where(user: current_user).limit(3)
      @department_listings = upcoming.where.not(user: current_user)
        .where(users: { department: current_user.department }).references(:users).limit(3)
    end

    # Looking up through current_user makes other people's listings a 404
    def set_own_listing
      @listing = current_user.listings.find(params[:id])
    end

    # New listings always start open; status can only change when editing
    def listing_params
      fields = %i[title description category starts_at ends_at location capacity late_join_allowed]
      fields << :status if action_name == "update"
      params.expect(listing: fields)
    end
end
