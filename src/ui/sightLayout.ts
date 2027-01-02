import type { Scope } from './scope'

/** Screen-space reservations for text, reticles and wide instrument panels.
 * Coordinates are in HUD pixels after the viewport's scale is applied.
 * Keep both storage and query order stable through a crowded furball. */
export class SightLayout {
  private readonly bounds = new Float32Array(60 * 4)
  private end = 0
  private permanent = 0
  private w = 0
  private h = 0

  begin(d: Scope, x: number, y: number, gunner: boolean, bombing: boolean, notices: number) {
    const { w, h, cx, small, narrow, touch } = d
    this.w = w
    this.h = h
    this.end = 0
    const left = Math.min(525, w * (narrow ? 0.57 : 0.37))
    const right = Math.min(350, w * (narrow ? 0.43 : 0.31))
    const gap = touch ? Math.min(h * 0.2, 172) : small ? 125 : 139
    this.reserve(0, 0, left, gap)
    this.reserve(w - right, 0, w, touch ? gap + 40 : small ? 172 : 194)
    if (!touch) this.reserve(cx - 222, 0, cx + 222, 119)
    if (notices) this.reserve(0, 0, left, notices + 15)
    const margin = Math.min(h * 0.265, 235)
    this.reserve(0, h - margin, Math.min(494, cx * 0.77), h)
    this.reserve(w - Math.min(360, cx * 0.67), h - margin, w, h)
    this.reserve(0, h - Math.min(h * 0.14, 115), w, h)
    if (touch) {
      if (narrow) {
        this.reserve(w - 200, 0.55 * h, w, 0.65 * h)
        this.reserve(w - 248, 0.719 * h, w, 0.85 * h)
        this.reserve(0, 0.501 * h, 122, 0.566 * h)
      } else {
        this.reserve(w - 379, 0.333 * h, w, 0.445 * h)
        this.reserve(w - 300, 0.502 * h, w, 0.777 * h)
        this.reserve(0, 0.328 * h, 154, 0.454 * h)
      }
      this.reserve(0, 0.472 * h, Math.min(w * 0.289, 327), 0.779 * h)
    }
    this.permanent = this.end
    // Lower priority labels may sit around a reticle but never in its center.
    this.reserve(x - 54, y - 49, x + 54, y + 68)
    const alertY = h * (small || touch ? 0.263 : 0.274)
    this.reserve(cx - 123, alertY - 18, cx + 123, alertY + 41)
    if (gunner) {
      const extent = small || narrow || touch ? 132 : 199
      this.reserve(x - extent, y + 87, x + extent, y + 194)
    }
    if (bombing) this.reserve(x - 76, y - Math.min(h * 0.14 + 50, 170), x + 76, y - 41)
  }

  reserve(left: number, top: number, right: number, bottom: number) {
    if (this.end >= this.bounds.length) return
    const b = this.bounds
    b[this.end++] = left
    b[this.end++] = top
    b[this.end++] = right
    b[this.end++] = bottom
  }

  room(x: number, y: number, w: number, h: number, panelsOnly = false) {
    const end = panelsOnly ? this.permanent : this.end
    const b = this.bounds
    if (x - w < 2 || x + w > this.w - 2 || y - h < 2 || y + h > this.h - 2) return false
    for (let i = 0; i < end; i += 4) {
      if (x + w > b[i] && x - w < b[i + 2] && y + h > b[i + 1] && y - h < b[i + 3]) return false
    }
    return true
  }
  claim(x: number, y: number, w: number, h: number) {
    if (!this.room(x, y, w, h)) return false
    this.reserve(x - w, y - h, x + w, y + h)
    return true
  }
}
