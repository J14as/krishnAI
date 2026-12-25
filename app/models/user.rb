class User < ActiveRecord::Base
  has_secure_password validations: false
  has_many :conversations
  has_many :reflections
  normalizes :email, with: ->(value) { value.strip.downcase }
  validates :username, presence: true, length: {maximum: 100}, uniqueness: true
  validates :email, format: {with: URI::MailTo::EMAIL_REGEXP}, length: {maximum: 150}, uniqueness: true
  validates :password, length: {minimum: 10}, if: -> { password.present? && new_record? }

  def verify(secret)
    return false unless secret.bytesize.between?(1, 1024)
    return secret.bytesize <= 72 && authenticate(secret) if password_digest.present?
    method, salt, digest = legacy_hash.to_s.split('$')
    return false unless digest && salt
    raw = case method
    when 'scrypt:32768:8:1'
      OpenSSL::KDF.scrypt(secret, salt: salt, N: 32768, r: 8, p: 1, length: 64)
    when /\Apbkdf2:sha256:([0-9]{5,7})\z/
      count = Regexp.last_match(1).to_i
      return false unless count.between?(10000, 2000000)
      OpenSSL::KDF.pbkdf2_hmac(secret, salt: salt, iterations: count, length: 32, hash: 'sha256')
    else return false
    end
    return false unless ActiveSupport::SecurityUtils.secure_compare(raw.unpack1('H*'), digest)
    update!(password: secret, legacy_hash: nil) if secret.bytesize <= 72
    true
  end
end
