import { Controller } from "@hotwired/stimulus"

// Opens a tab of the board in place and scrolls to it, without loading the page again.
export default class extends Controller {
  static values = { group: String }

  open(event) {
    const tab = document.querySelector(`.tab[data-group="${this.groupValue}"]`)
    if (!tab) return

    event.preventDefault()
    tab.click()
    document.getElementById("ilanlar").scrollIntoView()
  }
}
