import { Controller } from "@hotwired/stimulus"
import flatpickr from "flatpickr"

const turkish = {
  firstDayOfWeek: 1,
  rangeSeparator: " – ",
  time_24hr: true,
  weekdays: {
    shorthand: [ "Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt" ],
    longhand: [ "Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi" ]
  },
  months: {
    shorthand: [ "Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara" ],
    longhand: [ "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık" ]
  }
}

const TWO_HOURS = 2 * 60 * 60 * 1000

// Calendar pickers for a start and end time. The end follows the start so it can't fall before it.
export default class extends Controller {
  static targets = ["start", "end"]

  connect() {
    this.endPicker = flatpickr(this.endTarget, this.options())
    this.startPicker = flatpickr(this.startTarget, {
      ...this.options(),
      onChange: ([ start ]) => this.startChanged(start)
    })

    if (this.startPicker.selectedDates[0]) this.endPicker.set("minDate", this.startPicker.selectedDates[0])

    this.teardown = this.teardown.bind(this)
    document.addEventListener("turbo:before-cache", this.teardown)
  }

  disconnect() {
    document.removeEventListener("turbo:before-cache", this.teardown)
    this.teardown()
  }

  teardown() {
    this.startPicker?.destroy()
    this.endPicker?.destroy()
    this.startPicker = this.endPicker = null
  }

  startChanged(start) {
    if (!start) return

    this.endPicker.set("minDate", start)

    const end = this.endPicker.selectedDates[0]
    if (!end || end <= start) this.endPicker.setDate(new Date(start.getTime() + TWO_HOURS), true)
  }

  options() {
    return {
      locale: turkish,
      enableTime: true,
      time_24hr: true,
      minuteIncrement: 15,
      dateFormat: "Y-m-d\\TH:i",
      altInput: true,
      altFormat: "j F D, H:i",
      disableMobile: true
    }
  }
}
