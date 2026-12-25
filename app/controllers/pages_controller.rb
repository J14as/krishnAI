class PagesController < ApplicationController
  skip_before_action :require_user
  def chat
    @threads = current_user&.conversations&.order(updated_at: :desc)
    if @threads
      @thread = @threads.find(params.expect(:conv_id)) if params[:conv_id].present?
      @thread ||= @threads.first if request.path == '/chat'
    end
    @draft = session.delete(:draft) || field(:prompt).first(4000)
  end

  def daily
    @verses = JSON.parse(Rails.root.join('config/verses.json').read)
    @index = params[:verse] ? field(:verse).to_i % @verses.size : Date.current.jd % @verses.size
    @verse = @verses[@index]
  end

  def about; end

  def theme
    cookies.permanent[:theme] = cookies[:theme] == 'light' ? 'dark' : 'light'
    redirect_back fallback_location: '/', allow_other_host: false, status: :see_other
  end
end
