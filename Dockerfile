FROM node:24-bookworm-slim AS assets
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY app/javascript app/javascript
RUN npm run build && npm prune --omit=dev

FROM ruby:3.4-bookworm
WORKDIR /app
ENV RAILS_ENV=production BUNDLE_WITHOUT=development:test BUNDLE_FROZEN=true
COPY Gemfile Gemfile.lock ./
RUN bundle install && useradd --create-home rails
COPY --from=assets /usr/local/bin/node /usr/local/bin/node
COPY --from=assets /app/node_modules node_modules
COPY --from=assets /app/public public
COPY public/*.webp public/
COPY bin/rails bin/rails
COPY config.ru Rakefile ./
COPY app app
COPY config config
COPY db db
COPY lib lib
RUN mkdir -p log tmp && chown rails:rails log tmp
USER rails
EXPOSE 3000
CMD ["bundle", "exec", "puma", "-t", "3:10", "-b", "tcp://0.0.0.0:3000"]
