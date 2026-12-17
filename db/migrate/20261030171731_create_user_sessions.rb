class CreateUserSessions < ActiveRecord::Migration[8.1]
  def change
    create_table :user_sessions do |t|
      t.references :user, null: false, foreign_key: { on_delete: :cascade }
      # Only digests are stored: a leaked database gives no usable login
      t.string :token_digest, null: false
      t.string :previous_token_digest
      t.boolean :remembered, null: false, default: false
      t.datetime :rotated_at, null: false
      t.datetime :expires_at, null: false

      t.timestamps
    end
    add_index :user_sessions, :token_digest, unique: true
    add_index :user_sessions, :previous_token_digest, unique: true
    add_check_constraint :user_sessions, "expires_at > rotated_at", name: "user_sessions_expire_after_rotation"
    add_check_constraint :user_sessions, "token_digest <> previous_token_digest", name: "user_sessions_token_changes"

    # The signed remember me token is replaced by these sessions
    remove_column :users, :remember_generation, :integer, null: false, default: 0
  end
end
