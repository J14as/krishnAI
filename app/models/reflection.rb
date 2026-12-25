class Reflection < ActiveRecord::Base
  belongs_to :user
  validates :content, presence: true, length: {maximum: 20000}
end
