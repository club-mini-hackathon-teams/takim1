import { Controller } from "@hotwired/stimulus"
import * as Turbo from "@hotwired/turbo"

// Drag a card from the board onto "Panom" to join it; drag a note off "Panom" onto
// the side "İptal" zones to drop it and its reminder. The page then refreshes in place (morph).
export default class extends Controller {
  static targets = ["board", "cancel"]

  start(event) {
    const item = event.target.closest?.("[draggable][data-event-id]")
    if (!item) return
    this.dragged = { id: item.dataset.eventId, kind: item.dataset.kind }
    event.dataTransfer.effectAllowed = "move"
    event.dataTransfer.setData("text/plain", item.dataset.eventId)
    item.classList.add("is-dragging")
    // Shown once the browser has taken its drag picture of the card
    requestAnimationFrame(() => document.documentElement.classList.add(this.dragged.kind === "mine" ? "dragging-mine" : "dragging-card"))
  }

  end(event) {
    event.target.closest?.("[draggable]")?.classList.remove("is-dragging")
    document.documentElement.classList.remove("dragging-mine", "dragging-card")
    this.element.querySelectorAll(".is-over").forEach((zone) => zone.classList.remove("is-over"))
    this.cancelTargets.forEach((zone) => zone.classList.remove("is-over"))
    this.dragged = null
  }

  overBoard(event) {
    if (this.dragged?.kind !== "board") return
    event.preventDefault()
    event.currentTarget.classList.add("is-over")
  }

  leaveBoard(event) { event.currentTarget.classList.remove("is-over") }

  dropOnBoard(event) {
    if (this.dragged?.kind !== "board") return
    event.preventDefault()
    this.post(`/events/${this.dragged.id}/join`)
  }

  overCancel(event) {
    if (this.dragged?.kind !== "mine") return
    event.preventDefault()
    event.currentTarget.classList.add("is-over")
  }

  leaveCancel(event) { event.currentTarget.classList.remove("is-over") }

  dropOnCancel(event) {
    if (this.dragged?.kind !== "mine") return
    event.preventDefault()
    this.post(`/events/${this.dragged.id}/unpin`)
  }

  async post(path) {
    // redirect: "manual" keeps the flash message for the refresh below
    await fetch(path, { method: "POST", redirect: "manual", headers: { "Content-Type": "application/x-www-form-urlencoded" } })
    Turbo.visit(window.location.href, { action: "replace" })
  }
}
