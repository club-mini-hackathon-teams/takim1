// Background: square "pixels" light up where the mouse goes and fade out, in the theme's colours.
const CELL = 16
const FADE = 0.035

export function startPixelTrail(canvas) {
  if (!canvas || canvas.dataset.started || matchMedia("(prefers-reduced-motion: reduce)").matches) return
  canvas.dataset.started = "1"
  const ctx = canvas.getContext("2d")
  const lit = new Map() // "col,row" -> { a: alpha, c: colour }
  let colours = []
  let running = false
  let last = null

  const readColours = () => {
    const style = getComputedStyle(document.documentElement)
    colours = ["--mustard", "--rust", "--mustard", "--green"].map((name) => style.getPropertyValue(name).trim() || "#d9a62e")
  }
  const resize = () => {
    canvas.width = innerWidth
    canvas.height = innerHeight
  }
  resize()
  readColours()
  addEventListener("resize", resize)
  new MutationObserver(readColours).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] })

  const light = (x, y) => {
    const col = Math.floor(x / CELL), row = Math.floor(y / CELL)
    // the cell under the pointer plus a few random neighbours, so the trail looks hand-made
    for (let i = 0; i < 3; i++) {
      const dc = i ? Math.round((Math.random() - 0.5) * 3) : 0
      const dr = i ? Math.round((Math.random() - 0.5) * 3) : 0
      const key = `${col + dc},${row + dr}`
      const cell = lit.get(key)
      if (cell) cell.a = Math.min(1, cell.a + 0.5)
      else lit.set(key, { a: i ? 0.55 : 1, c: colours[Math.floor(Math.random() * colours.length)] })
    }
  }

  const draw = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    for (const [key, cell] of lit) {
      const [col, row] = key.split(",").map(Number)
      ctx.globalAlpha = cell.a * 0.55
      ctx.fillStyle = cell.c
      ctx.fillRect(col * CELL + 1, row * CELL + 1, CELL - 2, CELL - 2)
      cell.a -= FADE
      if (cell.a <= 0) lit.delete(key)
    }
    ctx.globalAlpha = 1
    if (lit.size) requestAnimationFrame(draw)
    else running = false
  }

  addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse") return
    // fill the cells between two events too, so fast moves leave an unbroken trail
    const from = last || { x: event.clientX, y: event.clientY }
    const steps = Math.max(1, Math.ceil(Math.hypot(event.clientX - from.x, event.clientY - from.y) / CELL))
    for (let s = 1; s <= steps; s++) light(from.x + ((event.clientX - from.x) * s) / steps, from.y + ((event.clientY - from.y) * s) / steps)
    last = { x: event.clientX, y: event.clientY }
    if (!running) { running = true; requestAnimationFrame(draw) }
  }, { passive: true })
  addEventListener("pointerleave", () => { last = null })
}
