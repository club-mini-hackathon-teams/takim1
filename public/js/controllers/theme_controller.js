import { Controller } from "@hotwired/stimulus"

const THEMES = [
  { id: "paper", name: "Kâğıt" },
  { id: "night", name: "Gece" },
  { id: "bilkent", name: "Bilkent" },
]

// Cycles the theme. The new colours spread from the button as a growing circle.
export default class extends Controller {
  static targets = ["name"]

  connect() { this.showName() }

  next() {
    const current = document.documentElement.dataset.theme || "paper"
    const index = THEMES.findIndex((theme) => theme.id === current)
    const next = THEMES[(index + 1) % THEMES.length].id
    const apply = () => {
      document.documentElement.dataset.theme = next
      localStorage.setItem("theme", next)
      this.showName()
    }

    if (!document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) return apply()

    const rect = this.element.getBoundingClientRect()
    const x = rect.left + rect.width / 2
    const y = rect.top + rect.height / 2
    const root = document.documentElement
    root.style.setProperty("--tx", `${x}px`)
    root.style.setProperty("--ty", `${y}px`)
    root.style.setProperty("--tr", `${Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))}px`)
    root.classList.add("theme-switching")
    document.startViewTransition(apply).finished.finally(() => root.classList.remove("theme-switching"))
  }

  showName() {
    const theme = THEMES.find((t) => t.id === document.documentElement.dataset.theme) || THEMES[0]
    if (this.hasNameTarget) this.nameTarget.textContent = theme.name
  }
}
