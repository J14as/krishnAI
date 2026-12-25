class Chat < ActiveRecord::Base
  belongs_to :conversation, touch: true
  validates :user_message, :ai_response, presence: true
end
