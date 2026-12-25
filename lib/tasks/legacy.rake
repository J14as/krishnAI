namespace :legacy do
  desc 'Import a read-only Flask snapshot: rake legacy:import[path-or-postgresql-url]'
  task :import, [:source] => :environment do |_, args|
    source = args.fetch(:source)
    if source.start_with?('postgresql://', 'postgres://')
      db = PG.connect(source)
      db.exec('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
      rows = ->(table) { db.exec(%(SELECT * FROM "#{table}" ORDER BY id)) }
    else
      require 'sqlite3'
      db = SQLite3::Database.new(source, readonly: true, results_as_hash: true)
      rows = ->(table) { db.execute(%(SELECT * FROM "#{table}" ORDER BY id)) }
    end
    User.transaction do
      abort 'Use an empty destination' if User.exists?
      rows.call('user').each do |u|
        User.create!(id: u['id'], username: u['username'], email: u['email'], legacy_hash: u.fetch('password_hash'))
      end
      rows.call('conversation').each do |c|
        Conversation.create!(c.slice('id','user_id','created_at').merge(title: c['title'].presence || 'New Chat'))
      end
      Conversation.connection.reset_pk_sequence!('conversations')
      recovered = {}
      rows.call('chat').each do |c|
        owner = User.find(c['user_id'])
        thread = c['conversation_id'] ? owner.conversations.find(c['conversation_id']) : (recovered[owner.id] ||= owner.conversations.create!(title: 'Recovered'))
        thread.chats.create!(c.slice('id','user_message','ai_response'))
      end
      rows.call('reflection').each { |r| Reflection.create!(r.slice('id','user_id','content')) }
      [User,Chat,Reflection,Conversation].each { |m| m.connection.reset_pk_sequence!(m.table_name) }
    end
  ensure
    db&.close
  end
end
