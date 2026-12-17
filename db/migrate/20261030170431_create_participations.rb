class CreateParticipations < ActiveRecord::Migration[8.1]
  def change
    create_table :participations do |t|
      t.references :user, null: false, foreign_key: { on_delete: :cascade }
      t.references :listing, null: false, foreign_key: { on_delete: :cascade }

      t.timestamps
    end
    add_index :participations, %i[listing_id user_id], unique: true

    # Seats taken, so listing cards don't have to count rows one by one
    add_column :listings, :participations_count, :integer, null: false, default: 0
  end
end
