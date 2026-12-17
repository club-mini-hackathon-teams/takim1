import { Controller } from "@hotwired/stimulus"

// Shows how many characters are left, using the field's own maxlength.
export default class extends Controller {
  static targets = ["input", "output"]

  connect() {
    this.update()
  }

  update() {
    const left = this.inputTarget.maxLength - this.inputTarget.value.length

    this.outputTarget.textContent = `${left} karakter kaldı`
    this.outputTarget.classList.toggle("char-count--low", left <= 10)

    // "required" alone would accept a field of only spaces
    const onlySpaces = this.inputTarget.required && this.inputTarget.value && !this.inputTarget.value.trim()
    this.inputTarget.setCustomValidity(onlySpaces ? "Sadece boşluk olamaz." : "")
  }
}
