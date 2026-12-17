class CreateUsers < ActiveRecord::Migration[8.1]
  def change
    create_table :users do |t|
      t.string :email, null: false
      t.string :password_digest, null: false
      t.string :department, null: false
      t.text :about
      t.boolean :activated, null: false, default: false
      t.float :average_rating, null: false, default: 0.0

      t.timestamps
    end
    add_index :users, :email, unique: true

    # Mirror the model validations so invalid data can't slip in from outside the app
    add_check_constraint :users, "average_rating >= 0 AND average_rating <= 5", name: "users_average_rating_range"
    add_check_constraint :users, "char_length(about) <= 500", name: "users_about_length"
  end
end
