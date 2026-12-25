require 'net/http'
class SessionsController < ApplicationController
  skip_before_action :require_user, except: :logout
  rate_limit to: 10, within: 3.minutes, if: -> { request.post? }, except: :logout

  def login
    return render :form if request.get?
    user = User.find_by(username: field(:username))
    if user&.verify(password)
      enter(user)
    else
      redirect_to '/login', alert: 'Invalid username or password.'
    end
  end

  def signup
    return render :form if request.get?
    unless password.bytesize.between?(10,72) && password.length >= 10 && !password.blank?
      return redirect_to '/signup', alert: 'Use at least 10 characters and no more than 72 bytes.'
    end
    enter(User.create!(username: field(:username), email: field(:email), password: password))
  rescue ActiveRecord::RecordInvalid, ActiveRecord::RecordNotUnique
    redirect_to '/signup', alert: 'Check the username and email, or sign in if already registered.'
  end

  def logout
    reset_session
    redirect_to '/', status: :see_other
  end

  def google
    return head :not_found unless google_enabled?
    session[:state] = SecureRandom.hex(32)
    session[:verifier] = SecureRandom.urlsafe_base64(64)
    options = {client_id: ENV['GOOGLE_CLIENT_ID'], redirect_uri: callback_url, response_type: 'code', scope: 'openid email profile', state: session[:state], code_challenge_method: 'S256', code_challenge: Base64.urlsafe_encode64(Digest::SHA256.digest(session[:verifier]), padding: false)}
    redirect_to "https://accounts.google.com/o/oauth2/v2/auth?#{options.to_query}", allow_other_host: true
  end

  def callback
    state = session.delete(:state)
    verifier = session.delete(:verifier)
    return failed unless google_enabled? && state && verifier && ActiveSupport::SecurityUtils.secure_compare(state, field(:state)) && field(:code).present?
    token = Net::HTTP.post_form(URI('https://oauth2.googleapis.com/token'), client_id: ENV['GOOGLE_CLIENT_ID'], client_secret: ENV['GOOGLE_CLIENT_SECRET'], code: field(:code), code_verifier: verifier, redirect_uri: callback_url, grant_type: 'authorization_code')
    return failed unless token.is_a?(Net::HTTPSuccess)
    info = Net::HTTP.get_response(URI('https://openidconnect.googleapis.com/v1/userinfo'), 'Authorization' => "Bearer #{JSON.parse(token.body).fetch('access_token')}")
    return failed unless info.is_a?(Net::HTTPSuccess)
    data = JSON.parse(info.body)
    return failed unless data['email_verified'] == true && data['sub'].present? && data['email'].present?
    user = User.find_by(google_id: data['sub'])
    unless user
      existing = User.find_by(email: data['email'])
      if existing
        return redirect_to('/login', alert: 'Sign in with your password before connecting Google.') unless current_user == existing && existing.google_id.nil?
        existing.update!(google_id: data['sub'])
        user = existing
      else
        user = User.create!(google_id: data['sub'], email: data['email'], username: "#{data['name'].presence || 'Seeker'}-#{SecureRandom.hex(4)}".first(100))
      end
    end
    enter(user)
  rescue StandardError => error
    Rails.logger.warn("Google callback: #{error.class}")
    failed
  end

  private

  def password
    params[:password].is_a?(String) ? params[:password] : ''
  end

  def callback_url
    "#{ENV.fetch('APP_ORIGIN', request.base_url)}/auth/google/callback"
  end

  def failed
    redirect_to '/login', alert: 'Could not verify Google sign-in. Try again.'
  end

  def enter(user)
    draft = field(:draft).truncate_bytes(1200)
    reset_session
    session[:user_id] = user.id
    session[:draft] = draft
    redirect_to '/dashboard', status: :see_other
  end
end
