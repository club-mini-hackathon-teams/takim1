class ProfilesController < ApplicationController
  before_action :require_login

  def edit
    @user = current_user
  end

  def update
    @user = current_user

    if @user.update(profile_params)
      redirect_to @user, notice: t("flash.profile_updated"), status: :see_other
    else
      render_form_errors :edit, partial: "profiles/form", user: @user
    end
  end

  private
    def profile_params
      params.expect(user: %i[name department about])
    end
end
