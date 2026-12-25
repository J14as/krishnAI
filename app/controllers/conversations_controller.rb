class ConversationsController < ApplicationController
  rate_limit to: 30, within: 1.minute, only: :create
  def create
    thread = current_user.conversations.create!(title: field(:title).first(100).presence || 'New Chat')
    CleanDraftJob.set(wait: 1.day).perform_later(current_user.id, thread.id)
    return redirect_to chat_path(conv_id: thread.id), status: :see_other unless request.path.start_with?('/api/')
    render json: thread.slice(:id,:title), status: :created
  end

  def show
    thread = current_user.conversations.find(params.expect(:id))
    render json: thread.slice(:id,:title).merge(messages: thread.chats.order(:id).as_json(only: [:id,:user_message,:ai_response,:model]))
  end

  def destroy
    current_user.conversations.find(params.expect(:id)).destroy!
    return redirect_to '/', status: :see_other unless request.path.start_with?('/api/')
    render json: {ok: true}
  end
end
