class CleanDraftJob < ActiveJob::Base
  def perform(user_id, id)
    thread = User.find_by(id: user_id)&.conversations&.find_by(id: id)
    thread&.with_lock do
      thread.destroy! if thread.chats.empty? && thread.title == 'New Chat' && thread.created_at <= 1.day.ago
    end
  end
end
