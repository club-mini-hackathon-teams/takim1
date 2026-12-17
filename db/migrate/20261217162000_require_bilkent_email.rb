# Accounts are for the Bilkent community only; the database keeps that rule too.
class RequireBilkentEmail < ActiveRecord::Migration[8.1]
  def change
    add_check_constraint :users, "email ~ '@([a-z0-9-]+\\.)?bilkent\\.edu\\.tr$'", name: "users_email_bilkent"
  end
end
