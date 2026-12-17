class AddLateJoinAllowedToListings < ActiveRecord::Migration[8.1]
  def change
    add_column :listings, :late_join_allowed, :boolean, null: false, default: false
  end
end
