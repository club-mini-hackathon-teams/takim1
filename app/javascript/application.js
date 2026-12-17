// Configure your import map in config/importmap.rb. Read more: https://github.com/rails/importmap-rails
import "@hotwired/turbo-rails"
import "controllers"

// Turbo only animates full page visits, so frame and stream updates join in here too.
// partial-swap tells the CSS to keep the page still and animate only what was replaced.
if (document.startViewTransition) {
  const animate = (event) => {
    const render = event.detail.render
    event.detail.render = (...args) => {
      document.documentElement.classList.add("partial-swap")
      document.startViewTransition(() => render(...args)).finished.finally(() => {
        document.documentElement.classList.remove("partial-swap")
      })
    }
  }

  document.addEventListener("turbo:before-frame-render", animate)
  document.addEventListener("turbo:before-stream-render", animate)
}
