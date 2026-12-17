// Turbo for page-less navigation, Stimulus for the small behaviours.
import "@hotwired/turbo"
import { Application } from "@hotwired/stimulus"
import HighlighterController from "./controllers/highlighter_controller.js"
import ListingBoardController from "./controllers/listing_board_controller.js"
import PasswordMatchController from "./controllers/password_match_controller.js"
import MyBoardController from "./controllers/my_board_controller.js"
import ThemeController from "./controllers/theme_controller.js"
import { startPixelTrail } from "./pixel_trail.js"

const application = Application.start()
application.register("highlighter", HighlighterController)
application.register("listing-board", ListingBoardController)
application.register("password-match", PasswordMatchController)
application.register("my-board", MyBoardController)
application.register("theme", ThemeController)

// Background pixel trail (the canvas is permanent, so it survives Turbo page changes)
startPixelTrail(document.getElementById("pixel_trail"))
document.addEventListener("turbo:load", () => startPixelTrail(document.getElementById("pixel_trail")))

// Turbo only animates full page visits, so frame updates join in here too.
// partial-swap tells the CSS to keep the page still and animate only what was replaced.
if (document.startViewTransition) {
  document.addEventListener("turbo:before-frame-render", (event) => {
    const render = event.detail.render
    event.detail.render = (...args) => {
      document.documentElement.classList.add("partial-swap")
      document.startViewTransition(() => render(...args)).finished.finally(() => {
        document.documentElement.classList.remove("partial-swap")
      })
    }
  })
}
