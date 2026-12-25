class ApplicationController < ActionController::Base
  before_action :no_store, :require_user
  helper_method :current_user, :google_enabled?
  rescue_from ActiveRecord::RecordNotFound do
    head :not_found
  end

  private

  def no_store
    response.headers['Cache-Control'] = 'no-store'
  end

  def current_user
    @current_user ||= User.find_by(id: session[:user_id]) if session[:user_id]
  end

  def require_user
    return if current_user
    request.path.start_with?('/api/') ? head(:unauthorized) : redirect_to('/login')
  end

  def google_enabled?
    %w[GOOGLE_CLIENT_ID GOOGLE_CLIENT_SECRET].all? { |key| ENV[key].present? }
  end

  def field(key)
    params[key].is_a?(String) ? params[key].strip : ''
  end
end
