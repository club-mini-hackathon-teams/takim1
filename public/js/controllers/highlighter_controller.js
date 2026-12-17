import { Controller } from "@hotwired/stimulus"

// Grows the marker behind the text as the mouse gets closer to it.
export default class extends Controller {
  static values = { radius: { type: Number, default: 280 } }

  connect() {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return

    this.track = this.track.bind(this)
    window.addEventListener("pointermove", this.track, { passive: true })
    this.tracking = true
  }

  disconnect() {
    if (this.tracking) window.removeEventListener("pointermove", this.track)
    cancelAnimationFrame(this.frame)
  }

  track(event) {
    if (event.pointerType !== "mouse") return

    cancelAnimationFrame(this.frame)
    this.frame = requestAnimationFrame(() => {
      const rect = this.element.getBoundingClientRect()
      const dx = Math.max(rect.left - event.clientX, 0, event.clientX - rect.right)
      const dy = Math.max(rect.top - event.clientY, 0, event.clientY - rect.bottom)
      const reach = Math.max(1 - Math.hypot(dx, dy) / this.radiusValue, 0)

      this.element.style.setProperty("--reach", reach.toFixed(3))
    })
  }
}
