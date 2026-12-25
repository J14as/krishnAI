ENV['RAILS_ENV'] = 'test'
require_relative '../config/environment'
require 'rails/test_help'

class IntegrationTest < ActionDispatch::IntegrationTest
  setup do
    host! 'localhost'
    @owner = User.create!(username: 'reader', email: 'reader@example.org', password: 'testing words')
    @thread = @owner.conversations.create!(title: 'Study')
    @entry = @owner.reflections.create!(content: 'Personal')
  end

  def submit(path, fields = {})
    get '/'
    token = css_select('meta[name=csrf-token]').first['content']
    post path, params: fields, headers: {'X-CSRF-Token' => token}
  end

  test 'private histories and reflections require their owner' do
    get "/api/conversations/#{@thread.id}/messages"
    assert_response :unauthorized
    submit '/signup', username: 'other', email: 'other@example.org', password: 'long enough'
    assert_redirected_to '/dashboard'
    get "/api/conversations/#{@thread.id}/messages"
    assert_response :not_found
    submit "/reflection/edit/#{@entry.id}", content: 'changed'
    assert_response :not_found
    submit "/delete-conversation/#{@thread.id}"
    assert_response :not_found
    assert_equal 'Personal', @entry.reload.content
    assert @thread.reload.persisted?
  end

  test 'owner can edit, remove and read history' do
    submit '/login', username: 'reader', password: 'testing words'
    assert_redirected_to '/dashboard'
    submit '/api/conversations', title: 'Private'
    assert_response :created
    get "/api/conversations/#{@thread.id}/messages"
    assert_response :success
    assert_equal 'Study', response.parsed_body['title']
    submit "/reflection/edit/#{@entry.id}", content: 'Updated'
    assert_equal 'Updated', @entry.reload.content
    submit "/reflection/delete/#{@entry.id}"
    assert_not Reflection.exists?(@entry.id)
    @thread.chats.create!(user_message: 'Study', ai_response: '**Sanskrit**')
    get '/chat', params: {conv_id: @thread.id}
    assert_response :success
    assert_select 'article strong', 'Sanskrit'
    submit '/api/chat/stream', message: ' '
    assert_response :bad_request
    submit '/logout'
    get '/reflection'
    assert_redirected_to '/login'
  end
end
