import { Controller } from "@hotwired/stimulus"

// The tabs and filters stay on the page while the events frame changes,
// so they are brought up to date here instead of being replaced.
export default class extends Controller {
  static targets = ["tab", "count"]

  select(event) {
    this.selectedUrl = new URL(event.currentTarget.href)
  }

  // Runs inside Turbo's render, so the highlight moves together with the new events.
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
    const when = url.searchParams.get("when") || "current"

    this.tabTargets.forEach((tab) => {
      const active = tab.dataset.when === when

      tab.classList.toggle("tab--active", active)
      active ? tab.setAttribute("aria-current", "true") : tab.removeAttribute("aria-current")
    })
  }

  updateCounts(frame) {
    const counts = JSON.parse(frame.dataset.counts || "{}")

    this.countTargets.forEach((count) => {
      const value = String(counts[count.dataset.when] ?? count.textContent)
      if (count.textContent !== value) count.textContent = value
    })
  }

}
