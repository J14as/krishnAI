class ReflectionsController < ApplicationController
  rescue_from ActiveRecord::RecordInvalid do
    redirect_to '/reflection', alert: 'Enter a reflection of up to 20,000 characters.'
  end
  def index
    @entries = current_user.reflections.order(id: :desc)
  end

  def create
    current_user.reflections.create!(content: field(:content))
    redirect_to '/reflection', status: :see_other
  end

  def update
    current_user.reflections.find(params.expect(:id)).update!(content: field(:content))
    redirect_to '/reflection', status: :see_other
  end

  def destroy
    current_user.reflections.find(params.expect(:id)).destroy!
    redirect_to '/reflection', status: :see_other
  end
end
