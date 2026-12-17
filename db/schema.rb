# This file is auto-generated from the current state of the database. Instead
# of editing this file, please use the migrations feature of Active Record to
# incrementally modify your database, and then regenerate this schema definition.
#
# This file is the source Rails uses to define your schema when running `bin/rails
# db:schema:load`. When creating a new database, `bin/rails db:schema:load` tends to
# be faster and is potentially less error prone than running all of your
# migrations from scratch. Old migrations may fail to apply correctly if those
# migrations use external dependencies or application code.
#
# It's strongly recommended that you check this file into your version control system.

ActiveRecord::Schema[8.1].define(version: 2026_12_17_163000) do
  # These are extensions that must be enabled in order to support this database
  enable_extension "pg_catalog.plpgsql"

  create_table "listings", force: :cascade do |t|
    t.bigint "user_id", null: false
    t.string "title", null: false
    t.text "description", null: false
    t.string "category", null: false
    t.datetime "starts_at", null: false
    t.datetime "ends_at", null: false
    t.string "location"
    t.integer "status", default: 0, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.integer "participations_count", default: 0, null: false
    t.boolean "late_join_allowed", default: false, null: false
    t.string "srs_id"
    t.index ["id", "user_id"], name: "index_listings_on_id_and_user_id", unique: true
    t.index ["srs_id"], name: "index_listings_on_srs_id", unique: true
    t.index ["user_id"], name: "index_listings_on_user_id"
    t.check_constraint "category::text = ANY (ARRAY['sports'::character varying::text, 'study'::character varying::text, 'project'::character varying::text, 'social'::character varying::text, 'games'::character varying::text, 'music'::character varying::text, 'arts'::character varying::text, 'travel'::character varying::text, 'volunteering'::character varying::text, 'other'::character varying::text])", name: "listings_category_listed"
    t.check_constraint "char_length(btrim(description)) > 0", name: "listings_description_present"
    t.check_constraint "char_length(btrim(title::text)) > 0", name: "listings_title_present"
    t.check_constraint "char_length(description) <= 250", name: "listings_description_length"
    t.check_constraint "char_length(location::text) <= 100", name: "listings_location_length"
    t.check_constraint "char_length(title::text) <= 50", name: "listings_title_length"
    t.check_constraint "ends_at > starts_at", name: "listings_ends_after_starts"
    t.check_constraint "participations_count >= 0", name: "listings_participations_count_positive"
    t.check_constraint "status = ANY (ARRAY[0, 2, 3])", name: "listings_status_listed"
  end

  create_table "participations", force: :cascade do |t|
    t.bigint "user_id", null: false
    t.bigint "listing_id", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.bigint "listing_owner_id", null: false
    t.index ["listing_id", "user_id"], name: "index_participations_on_listing_id_and_user_id", unique: true
    t.index ["listing_id"], name: "index_participations_on_listing_id"
    t.index ["user_id"], name: "index_participations_on_user_id"
    t.check_constraint "user_id <> listing_owner_id", name: "participations_not_own_listing"
  end

  create_table "user_sessions", force: :cascade do |t|
    t.bigint "user_id", null: false
    t.string "token_digest", null: false
    t.string "previous_token_digest"
    t.boolean "remembered", default: false, null: false
    t.datetime "rotated_at", null: false
    t.datetime "expires_at", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["previous_token_digest"], name: "index_user_sessions_on_previous_token_digest", unique: true
    t.index ["token_digest"], name: "index_user_sessions_on_token_digest", unique: true
    t.index ["user_id"], name: "index_user_sessions_on_user_id"
    t.check_constraint "expires_at > rotated_at", name: "user_sessions_expire_after_rotation"
    t.check_constraint "token_digest::text <> previous_token_digest::text", name: "user_sessions_token_changes"
  end

  create_table "users", force: :cascade do |t|
    t.string "email", null: false
    t.string "password_digest", null: false
    t.string "department", null: false
    t.text "about"
    t.boolean "activated", default: false, null: false
    t.float "average_rating", default: 0.0, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.string "name", null: false
    t.boolean "admin", default: false, null: false
    t.string "api_token"
    t.index ["api_token"], name: "index_users_on_api_token", unique: true
    t.index ["email"], name: "index_users_on_email", unique: true
    t.check_constraint "average_rating >= 0::double precision AND average_rating <= 5::double precision", name: "users_average_rating_range"
    t.check_constraint "char_length(about) <= 500", name: "users_about_length"
    t.check_constraint "char_length(btrim(name::text)) > 0", name: "users_name_present"
    t.check_constraint "char_length(name::text) <= 50", name: "users_name_length"
    t.check_constraint "department::text = ANY (ARRAY['ctis'::character varying::text, 'thm'::character varying::text, 'arch'::character varying::text, 'comd'::character varying::text, 'fa'::character varying::text, 'gra'::character varying::text, 'iaed'::character varying::text, 'laud'::character varying::text, 'man'::character varying::text, 'econ'::character varying::text, 'hist'::character varying::text, 'ir'::character varying::text, 'pols'::character varying::text, 'psyc'::character varying::text, 'edu'::character varying::text, 'cs'::character varying::text, 'eee'::character varying::text, 'ie'::character varying::text, 'me'::character varying::text, 'amer'::character varying::text, 'hart'::character varying::text, 'trin'::character varying::text, 'elit'::character varying::text, 'phil'::character varying::text, 'edeb'::character varying::text, 'law'::character varying::text, 'mus'::character varying::text, 'thea'::character varying::text, 'chem'::character varying::text, 'math'::character varying::text, 'mbg'::character varying::text, 'phys'::character varying::text])", name: "users_department_listed"
    t.check_constraint "email::text = lower(email::text) AND email::text ~ '^[^@[:space:]]+@[^@[:space:]]+$'::text", name: "users_email_format"
    t.check_constraint "email::text ~ '@([a-z0-9-]+\\.)?bilkent\\.edu\\.tr$'::text", name: "users_email_bilkent"
  end

  add_foreign_key "listings", "users", on_delete: :cascade
  add_foreign_key "participations", "listings", column: ["listing_id", "listing_owner_id"], primary_key: ["id", "user_id"], name: "participations_listing_owner_fk", on_delete: :cascade
  add_foreign_key "participations", "listings", on_delete: :cascade
  add_foreign_key "participations", "users", on_delete: :cascade
  add_foreign_key "user_sessions", "users", on_delete: :cascade
end
