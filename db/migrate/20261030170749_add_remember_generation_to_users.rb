class AddRememberGenerationToUsers < ActiveRecord::Migration[8.1]
  def change
    # Part of the remember me token: raising it on logout cancels every token handed out so far
    add_column :users, :remember_generation, :integer, null: false, default: 0
  end
end
