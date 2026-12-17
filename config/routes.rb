Rails.application.routes.draw do
  root "listings#index"

  get "login", to: "sessions#new"
  post "login", to: "sessions#create"
  delete "logout", to: "sessions#destroy"
  get "signup", to: "users#new"
  post "signup", to: "users#create"

  resources :listings do
    resource :participation, only: %i[create destroy]
  end
  resources :users, only: :show
  resource :profile, only: %i[edit update]

  namespace :api do
    resources :srs_events, only: :create
    resource :registrations, only: :update
  end

  # Reveal health status on /up that returns 200 if the app boots with no exceptions, otherwise 500.
  get "up" => "rails/health#show", as: :rails_health_check
end
