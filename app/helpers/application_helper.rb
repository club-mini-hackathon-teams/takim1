module ApplicationHelper
  def category_label(category)
    t("listing.categories.#{category}")
  end

  def status_label(status)
    t("listing.statuses.#{status}")
  end

  # Open upcoming listings need no stamp; the rest say what state they are really in.
  def listing_stamp(listing)
    case listing.group
    when "happening" then { label: t("listing.groups.happening"), style: "happening" }
    when "inactive" then { label: status_label(listing.cancelled? ? "cancelled" : "completed"), style: "inactive" }
    else { label: status_label("occupied"), style: "occupied" } if listing.occupied?
    end
  end

  def days_left_label(listing)
    days = (listing.starts_at.to_date - Date.current).to_i

    case days
    when 0 then t("listing.starts_today")
    when 1 then t("listing.starts_tomorrow")
    else t("listing.days_left", count: days)
    end
  end

  def department_label(department)
    department.upcase
  end

  def listing_time_range(listing)
    start_text = l(listing.starts_at, format: :listing)

    if listing.starts_at.to_date == listing.ends_at.to_date
      "#{start_text} – #{l(listing.ends_at, format: :clock)}"
    else
      "#{start_text} – #{l(listing.ends_at, format: :listing)}"
    end
  end
end
