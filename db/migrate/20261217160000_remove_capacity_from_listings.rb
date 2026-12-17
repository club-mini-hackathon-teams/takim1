# Events have no seat limit any more: anyone can join, so capacity and the "occupied" status go away.
class RemoveCapacityFromListings < ActiveRecord::Migration[8.1]
  def up
    remove_check_constraint :listings, name: "listings_seats_fit_capacity"
    remove_check_constraint :listings, name: "listings_capacity_range", if_exists: true
    remove_check_constraint :listings, name: "listings_status_listed"

    execute "UPDATE listings SET status = 0 WHERE status = 1"
    add_check_constraint :listings, "status IN (0, 2, 3)", name: "listings_status_listed"
    add_check_constraint :listings, "participations_count >= 0", name: "listings_participations_count_positive"

    remove_column :listings, :capacity
  end

  def down
    add_column :listings, :capacity, :integer, default: 5, null: false
    remove_check_constraint :listings, name: "listings_participations_count_positive"
    remove_check_constraint :listings, name: "listings_status_listed"
    add_check_constraint :listings, "status BETWEEN 0 AND 3", name: "listings_status_listed"
    add_check_constraint :listings, "capacity >= 1 AND capacity <= 30", name: "listings_capacity_range"
    add_check_constraint :listings, "participations_count BETWEEN 0 AND capacity", name: "listings_seats_fit_capacity"
  end
end
