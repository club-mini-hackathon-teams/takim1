import { Controller } from "@hotwired/stimulus"

// Lets the browser stop the form when the two passwords differ. The model checks this again.
export default class extends Controller {
  static targets = ["password", "confirmation"]

  check() {
    const differs = this.confirmationTarget.value && this.passwordTarget.value !== this.confirmationTarget.value

    this.confirmationTarget.setCustomValidity(differs ? "Şifreler aynı değil." : "")
  }
}
