class SessionsController < ApplicationController
  rate_limit to: 10, within: 3.minutes, only: :create,
    with: -> { redirect_to login_path, alert: t("flash.too_many_attempts"), status: :see_other }

  def new
  end

  def create
    user = User.authenticate_by(email: params[:email].to_s, password: params[:password].to_s)

    if user
      start_session(user, remember: params[:remember_me] == "1")
      redirect_to root_path, status: :see_other
    else
      @login_error = t("flash.invalid_login")
      render_form_errors :new, partial: "sessions/form", error: @login_error
    end
  end

  def destroy
    end_session
    redirect_to root_path, notice: t("flash.logged_out"), status: :see_other
  end
end
