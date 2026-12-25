class Conversation < ActiveRecord::Base
  belongs_to :user
  has_many :chats
  validates :title, presence: true, length: { maximum: 100 }

  def context
    chats.order(id: :desc).limit(12).reverse.flat_map do |chat|
      [{role: 'user', content: chat.user_message.first(2000)}, {role: 'assistant', content: chat.ai_response.first(3000)}]
    end
  end
end
