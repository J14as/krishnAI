class CreateSanctuary < ActiveRecord::Migration[8.1]
  def change
    create_table :users do |t|
      t.string :username, null: false, index: {unique: true}
      t.string :email, null: false, index: {unique: true}
      t.string :google_id, index: {unique: true}
      t.string :password_digest
      t.string :legacy_hash
      t.timestamps
    end
    create_table :conversations do |t|
      t.references :user, foreign_key: true, null: false
      t.string :title, null: false, default: 'New Chat'
      t.timestamps
      t.index [:user_id,:updated_at]
    end
    create_table :chats do |t|
      t.references :conversation, null: false, foreign_key: {on_delete: :cascade}
      t.text :user_message, null: false
      t.text :ai_response, null: false
      t.string :model
      t.index [:conversation_id,:id]
      t.timestamps
    end
    create_table :reflections do |t|
      t.references :user, foreign_key: true, null: false
      t.text :content, null: false
      t.timestamps
    end
  end
end
