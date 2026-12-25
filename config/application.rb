require_relative 'boot'
require 'rails'
require 'active_record/railtie'
require 'active_job/railtie'
require 'action_controller/railtie'
require 'action_view/railtie'
require 'rails/test_unit/railtie'
Bundler.require(*Rails.groups)

module Krishnai
  class Application < Rails::Application
    config.load_defaults 8.1
    config.encoding = 'utf-8'
    config.eager_load = Rails.env.production?
    config.enable_reloading = Rails.env.development?
    config.filter_parameters += %i[password secret token code state message content email]
    config.active_record.dump_schema_after_migration = !Rails.env.production?
    config.active_job.queue_adapter = Rails.env.production? ? :good_job : :async
    config.good_job.dequeue_query_sort = :scheduled_at
    config.cache_store = :memory_store
    config.session_store :cookie_store, key: '_krishnai', expire_after: 14.days, httponly: true, secure: Rails.env.production?
    config.action_dispatch.cookies_same_site_protection = ->(req) { Rails.env.development? && req.ssl? ? :none : :lax }
    config.public_file_server.enabled = true
    config.action_dispatch.default_headers['Referrer-Policy'] = 'same-origin'
    config.content_security_policy do |p|
      p.default_src :self
      p.object_src :none
      p.base_uri :self
      p.form_action :self, 'https://accounts.google.com'
    end
    if Rails.env.production?
      config.force_ssl = true
      config.hosts << URI(ENV.fetch('APP_ORIGIN')).host
      config.log_level = :info
      config.logger = ActiveSupport::Logger.new($stdout)
    elsif Rails.env.development?
      config.hosts << 'rails-krishnai-migration-plan-6ed9ad6afee3db97.v0.build'
    end
  end
end
