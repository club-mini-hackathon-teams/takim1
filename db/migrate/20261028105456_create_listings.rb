class CreateListings < ActiveRecord::Migration[8.1]
  def change
    create_table :listings do |t|
      t.references :user, null: false, foreign_key: { on_delete: :cascade }
      t.string :title, null: false
      t.text :description, null: false
      t.string :category, null: false
      t.datetime :starts_at, null: false
      t.datetime :ends_at, null: false
      t.string :location
      t.integer :capacity, null: false, default: 5
      t.integer :status, null: false, default: 0

      t.timestamps
    end

    # Mirror the model validations so invalid data can't slip in from outside the app
    add_check_constraint :listings, "char_length(title) <= 50", name: "listings_title_length"
    add_check_constraint :listings, "char_length(description) <= 250", name: "listings_description_length"
    add_check_constraint :listings, "char_length(location) <= 100", name: "listings_location_length"
    add_check_constraint :listings, "ends_at > starts_at", name: "listings_ends_after_starts"
    add_check_constraint :listings, "capacity BETWEEN 1 AND 30", name: "listings_capacity_range"
  end
end
