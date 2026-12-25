class ChatsController < ApplicationController
  include ActionController::Live
  rate_limit to: 12, within: 1.minute
  before_action :prepare_turn

  def create
    generate { |_| }
    redirect_to chat_path(conv_id: @thread.id), status: :see_other
  rescue StandardError
    redirect_to '/', alert: 'No complete answer was received. Please try again.'
  end

  def stream
    response.headers['Content-Type'] = 'text/event-stream'
    response.headers['X-Accel-Buffering'] = 'no'
    response.headers['Last-Modified'] = Time.current.httpdate
    sse = SSE.new(response.stream)
    begin
      sse.write({conversation_id: @thread.id, title: @thread.title}, event: 'meta')
      chat = generate { |text| sse.write({text: text}, event: 'token') }
      sse.write({conversation_id: @thread.id, title: @thread.title, chat_id: chat.id, model: chat.model}, event: 'done')
    rescue IOError, ActionController::Live::ClientDisconnected
      return
    rescue StandardError => error
      Rails.logger.warn("Chat failed: #{error.class}")
      sse.write({message: 'No complete answer was received. Please retry.'}, event: 'error')
    ensure
      sse.close
    end
  end

  private

  def prepare_turn
    @message = field(:message)
    return head :bad_request unless @message.length.between?(1,4000)
    id = params[:conversation_id] || params[:conv_id]
    return head :bad_request if id && !id.to_s.match?(/\A\d+\z/)
    @thread = current_user.conversations.find(id) if id
    @thread ||= current_user.conversations.order(updated_at: :desc).first if action_name == 'create'
    @thread ||= current_user.conversations.build
  end

  def generate(&block)
    data = Guidance.new(@thread, @message, field(:model)).stream(&block)
    Conversation.transaction do
      @thread.lock! if @thread.persisted?
      if ['First Chat','New Chat'].include?(@thread.title) && !@thread.chats.exists?
        @thread.title = @message.squish.truncate(37, omission: '…')
      end
      @thread.save!
      @thread.chats.create!(data)
    end
  end
end
