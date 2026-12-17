# JSON endpoints for the browser extensions. They log in with the token shown on the student's profile.
module Api
  class BaseController < ActionController::API
    include ActionController::HttpAuthentication::Token::ControllerMethods

    before_action :authenticate

    private
      attr_reader :current_user

      def authenticate
        @current_user = authenticate_with_http_token { |token, _options| User.find_by(api_token: token) if token.present? }
        render json: { error: "Geçersiz eklenti anahtarı" }, status: :unauthorized unless @current_user
      end

      def require_admin
        render json: { error: "Bu işlem sadece adminler içindir" }, status: :forbidden unless current_user.admin?
      end
  end
end
