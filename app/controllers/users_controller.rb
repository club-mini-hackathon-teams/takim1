class UsersController < ApplicationController
  def new
    @user = User.new
  end

  def create
    @user = User.new(user_params)

    if @user.save
      start_session(@user)
      redirect_to root_path, notice: t("flash.signed_up"), status: :see_other
    else
      render_form_errors :new, partial: "users/form", user: @user
    end
  end

  def show
    @user = User.find(params[:id])
    load_listing_board(@user.listings.includes(:user))
  end

  private
    # activated and average_rating are managed by the app, never by the user
    def user_params
      params.expect(user: %i[name email password password_confirmation department about])
    end
end
