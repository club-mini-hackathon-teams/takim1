# SRS GE 250 events are fed in by an admin through the browser extension and matched by their SRS id.
# Every student gets an API token so their extension can sync their GE 250 registrations.
class AddSrsFields < ActiveRecord::Migration[8.1]
  def change
    add_column :listings, :srs_id, :string
    add_index :listings, :srs_id, unique: true

    add_column :users, :admin, :boolean, default: false, null: false
    add_column :users, :api_token, :string
    add_index :users, :api_token, unique: true
  end
end
