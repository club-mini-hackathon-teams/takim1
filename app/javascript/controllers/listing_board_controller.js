import { Controller } from "@hotwired/stimulus"

// The tabs and filters stay on the page while the listings frame changes,
// so they are brought up to date here instead of being replaced.
export default class extends Controller {
  static targets = ["tab", "filter", "count"]

  select(event) {
    this.selectedUrl = new URL(event.currentTarget.href)
  }

  // Runs inside Turbo's render, so the highlight moves together with the new listings.
  render(event) {
    const render = event.detail.render
    const selectedUrl = this.selectedUrl
    this.selectedUrl = null

    event.detail.render = (currentFrame, newFrame) => {
      if (selectedUrl) this.applySelection(selectedUrl)
      this.updateCounts(newFrame)
      return render(currentFrame, newFrame)
    }
  }

  applySelection(url) {
    const group = url.searchParams.get("group") || "active"
    const category = url.searchParams.get("category") || ""

    this.tabTargets.forEach((tab) => {
      const active = tab.dataset.group === group

      tab.classList.toggle("tab--active", active)
      active ? tab.setAttribute("aria-current", "true") : tab.removeAttribute("aria-current")
      tab.href = this.boardUrl(url, tab.dataset.group, category)
    })

    this.filterTargets.forEach((filter) => {
      filter.classList.toggle("filter--active", filter.dataset.category === category)
      filter.href = this.boardUrl(url, group, filter.dataset.category)
    })
  }

  updateCounts(frame) {
    const counts = JSON.parse(frame.dataset.counts || "{}")

    this.countTargets.forEach((count) => {
      const value = String(counts[count.dataset.group] ?? count.textContent)
      if (count.textContent !== value) count.textContent = value
    })
  }

  boardUrl(url, group, category) {
    const next = new URL(url)

    next.searchParams.delete("page")
    next.searchParams.set("group", group)
    category ? next.searchParams.set("category", category) : next.searchParams.delete("category")

    return next.href
  }
}
