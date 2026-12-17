class AddNameToUsers < ActiveRecord::Migration[8.1]
  def up
    add_column :users, :name, :string

    # Existing accounts have no name yet, so start from the part before the @
    execute "UPDATE users SET name = split_part(email, '@', 1)"

    change_column_null :users, :name, false
    add_check_constraint :users, "char_length(name) <= 50", name: "users_name_length"
  end

  def down
    remove_check_constraint :users, name: "users_name_length"
    remove_column :users, :name
  end
end
