# Every rule the app enforces also lives in the database, so nothing can get around the models.
# The lists are written out on purpose: a migration must not change when the models change later.
class AddDatabaseRules < ActiveRecord::Migration[8.1]
  DEPARTMENTS = %w[ctis thm arch comd fa gra iaed laud man econ hist ir pols psyc edu cs eee ie me
                   amer hart trin elit phil edeb law mus thea chem math mbg phys].freeze
  CATEGORIES = %w[sports study project social games music arts travel volunteering other].freeze

  def up
    add_check_constraint :users, "char_length(btrim(name)) > 0", name: "users_name_present"
    add_check_constraint :users, "email = lower(email) AND email ~ '^[^@[:space:]]+@[^@[:space:]]+$'", name: "users_email_format"
    add_check_constraint :users, "department IN (#{quoted(DEPARTMENTS)})", name: "users_department_listed"

    add_check_constraint :listings, "char_length(btrim(title)) > 0", name: "listings_title_present"
    add_check_constraint :listings, "char_length(btrim(description)) > 0", name: "listings_description_present"
    add_check_constraint :listings, "category IN (#{quoted(CATEGORIES)})", name: "listings_category_listed"
    add_check_constraint :listings, "status BETWEEN 0 AND 3", name: "listings_status_listed"
    add_check_constraint :listings, "participations_count BETWEEN 0 AND capacity", name: "listings_seats_fit_capacity"

    # A check can't look at another table, so each seat carries the owner of its listing.
    # The composite foreign key keeps that copy honest, the check keeps owners out of their own seats.
    add_column :participations, :listing_owner_id, :bigint
    execute "UPDATE participations SET listing_owner_id = listings.user_id FROM listings WHERE listings.id = participations.listing_id"
    change_column_null :participations, :listing_owner_id, false
    add_index :listings, %i[id user_id], unique: true
    add_foreign_key :participations, :listings, column: %i[listing_id listing_owner_id], primary_key: %i[id user_id],
      on_delete: :cascade, name: "participations_listing_owner_fk"
    add_check_constraint :participations, "user_id <> listing_owner_id", name: "participations_not_own_listing"
  end

  def down
    remove_check_constraint :participations, name: "participations_not_own_listing"
    remove_foreign_key :participations, name: "participations_listing_owner_fk"
    remove_index :listings, %i[id user_id]
    remove_column :participations, :listing_owner_id

    %w[seats_fit_capacity status_listed category_listed description_present title_present].each do |rule|
      remove_check_constraint :listings, name: "listings_#{rule}"
    end
    %w[department_listed email_format name_present].each do |rule|
      remove_check_constraint :users, name: "users_#{rule}"
    end
  end

  private
    def quoted(values)
      values.map { |value| connection.quote(value) }.join(", ")
    end
end
