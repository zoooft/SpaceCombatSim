import { Matrix4, Vector3 } from 'three'
import { clamp } from '../game/data'

export const ink = '#061323',
  cool = '#62dbff',
  mint = '#76f8d8',
  hot = '#ff9843',
  orange = '#ff7533',
  red = '#ff635c'
export const bright = '#f3f9ff',
  steel = '#a0b8cb',
  line = '#6f99b978',
  dark = '#030b16e6'
export const white = '#ffffff'
export const TAU = Math.PI * 2
export const font = (size: number) => '600 ' + size + 'px "Barlow Condensed",sans-serif'
export const mono = (size: number) => '500 ' + size + 'px "IBM Plex Mono",monospace'
export const body = (size: number) => '550 ' + size + 'px "Space Grotesk Variable",sans-serif'
export const sm = mono(12),
  md = mono(14),
  xs = mono(11),
  lg = font(22),
  heading = font(26)
type Pixel = string | CanvasGradient
const zd = new Vector3()
/** Logical instrument coordinates are independent of the 3D render scale.
 * The canvas stays pixel sharp when dynamic resolution kicks in. */
export class Scope {
  readonly c: CanvasRenderingContext2D
  readonly clip = new Matrix4()
  w = 0
  h = 0
  cx = 0
  cy = 0
  scale = 1
  edge = 36
  ratio = 1
  small = false
  narrow = false
  touch = false
  x = 0
  y = 0
  z = 0
  pixels = 0
  private mask?: HTMLCanvasElement
  private fade!: CanvasGradient
  protected damage!: CanvasGradient
  protected shieldDamage!: CanvasGradient
  protected fieldSweep!: CanvasGradient
  constructor(
    readonly canvas: HTMLCanvasElement,
    private readonly software = false,
  ) {
    // Chromium's accelerated path competes for raster threads on an emulated
    // GPU. Keep the HUD in the CPU-backed canvas on that adapter.
    this.c = canvas.getContext('2d', { alpha: true, willReadFrequently: software })!
  }
  resize(width = innerWidth, height = innerHeight) {
    const ratio = clamp(window.devicePixelRatio || 1, 1, 2)
    const k = clamp(Math.min(height / 837, width / 1380), 0.59, 1.95)
    this.scale = k
    this.ratio = ratio * k
    this.w = width / k
    this.h = height / k
    this.cx = 0.5 * this.w
    this.cy = 0.5 * this.h
    this.small = this.w < 1190 || this.h < 660
    this.narrow = width / height < 1.09
    this.edge = this.narrow ? 22 : this.small ? 25 : 36
    this.canvas.width = Math.ceil(width * ratio)
    this.canvas.height = Math.ceil(height * ratio)
    const c = this.c
    c.setTransform(this.ratio, 0, 0, this.ratio, 0, 0)
    c.textBaseline = 'middle'
    c.lineCap = 'round'
    c.lineJoin = 'round'
    this.fade = c.createLinearGradient(0, 0, 0, this.h)
    this.fade.addColorStop(0, 'rgba(2,7,18,.83)')
    this.fade.addColorStop(0.186, 'rgba(0,5,17,0)')
    this.fade.addColorStop(0.761, 'rgba(0,5,17,0)')
    this.fade.addColorStop(1, 'rgba(1,6,17,.79)')
    if (this.software && this.canvas.width * this.canvas.height < 3.2e6) {
      const mask = (this.mask ??= document.createElement('canvas'))
      mask.width = this.canvas.width
      mask.height = this.canvas.height
      const ink = mask.getContext('2d', { willReadFrequently: true })!
      ink.setTransform(this.ratio, 0, 0, this.ratio, 0, 0)
      ink.fillStyle = this.fade
      ink.fillRect(0, 0, this.w, this.h)
    } else this.mask = undefined
    const vignette = (tint: string) => {
      const f = c.createRadialGradient(
        this.cx,
        this.cy,
        this.h * 0.31,
        this.cx,
        this.cy,
        Math.hypot(this.cx, this.cy),
      )
      f.addColorStop(0, tint + '00')
      f.addColorStop(1, tint)
      return f
    }
    this.damage = vignette('#d32519')
    this.shieldDamage = vignette('#007bbf')
    this.fieldSweep = vignette('#3de6ff')
  }
  begin(projection: Matrix4, lens: number, touch: boolean) {
    this.clip.copy(projection)
    this.pixels = lens * this.cy
    this.touch = touch
    if (this.mask) {
      // A source copy is a single full-surface overwrite, including the
      // transparent center. No old target labels survive a new frame.
      const c = this.c
      c.resetTransform()
      c.globalCompositeOperation = 'copy'
      c.drawImage(this.mask, 0, 0)
      c.globalCompositeOperation = 'source-over'
      c.setTransform(this.ratio, 0, 0, this.ratio, 0, 0)
      return
    }
    this.c.clearRect(0, 0, this.w, this.h)
    this.rect(0, 0, this.w, this.h * 0.186, this.fade)
    this.rect(0, this.h * 0.761, this.w, this.h * 0.239, this.fade)
  }
  /** Homogeneous projection also keeps a signed depth when a target is aft.
   * Dividing X and Y by |W| gives a stable direction for edge arrows. */
  project(p: Vector3) {
    const e = this.clip.elements
    const w = (this.z = e[3] * p.x + e[7] * p.y + e[11] * p.z + e[15])
    const d = 1 / Math.max(0.0001, Math.abs(w))
    this.x = this.cx * (1 + d * (e[0] * p.x + e[4] * p.y + e[8] * p.z + e[12]))
    this.y = this.cy * (1 - d * (e[1] * p.x + e[5] * p.y + e[9] * p.z + e[13]))
    return w > 0.1 && this.x > 0 && this.y > 0 && this.x < this.w && this.y < this.h
  }
  direction(origin: Vector3, dir: Vector3, distance: number) {
    return this.project(zd.copy(origin).addScaledVector(dir, distance))
  }
  rect(x: number, y: number, w: number, h: number, color: Pixel) {
    this.c.fillStyle = color
    this.c.fillRect(x, y, w, h)
  }
  text(
    label: string,
    x: number,
    y: number,
    face: string,
    color: string,
    align: CanvasTextAlign = 'left',
    outline = false,
    limit?: number,
  ) {
    const c = this.c
    c.font = face
    c.textAlign = align
    if (outline) {
      c.strokeStyle = 'rgba(1,8,15,.84)'
      c.lineWidth = 3.5
      if (limit) c.strokeText(label, x, y, limit)
      else c.strokeText(label, x, y)
    }
    c.fillStyle = color
    if (limit) c.fillText(label, x, y, limit)
    else c.fillText(label, x, y)
  }
  line(x: number, y: number, endX: number, endY: number, color: Pixel, width = 1) {
    const c = this.c
    c.strokeStyle = color
    c.lineWidth = width
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(endX, endY)
    c.stroke()
  }
  arc(x: number, y: number, r: number, color: string, thickness = 1, from = 0, to = TAU) {
    if (r <= 0) return
    const c = this.c
    c.strokeStyle = color
    c.lineWidth = thickness
    c.beginPath()
    c.arc(x, y, r, from, to)
    c.stroke()
  }
  dot(x: number, y: number, r: number, color: string) {
    const c = this.c
    c.fillStyle = color
    c.beginPath()
    c.arc(x, y, r, 0, TAU)
    c.fill()
  }
  diamond(x: number, y: number, r: number, color: string, width = 1.75, solid = false) {
    const c = this.c
    c.beginPath()
    c.moveTo(x, y - r)
    c.lineTo(x + r, y)
    c.lineTo(x, y + r)
    c.lineTo(x - r, y)
    c.closePath()
    if (solid) {
      c.fillStyle = color
      c.fill()
    } else {
      c.lineWidth = width
      c.strokeStyle = color
      c.stroke()
    }
  }
  ticks(x: number, y: number, w: number, h: number, current: number, max: number, color: string, gap = 2) {
    const c = this.c
    const pitch = (w + gap) / max
    for (let i = 0; i < max; i++) {
      c.fillStyle = i < current ? color : '#2b4158e0'
      c.fillRect(x + i * pitch, y, pitch - gap, h)
    }
  }
  slant(x: number, y: number, w: number, h: number, fill: Pixel, cut = 10, flip = false) {
    const c = this.c
    c.beginPath()
    if (!flip) {
      c.moveTo(x, y)
      c.lineTo(x + w - cut, y)
      c.lineTo(x + w, y + cut)
      c.lineTo(x + w, y + h)
      c.lineTo(x, y + h)
    } else {
      c.moveTo(x + cut, y)
      c.lineTo(x + w, y)
      c.lineTo(x + w, y + h)
      c.lineTo(x, y + h)
      c.lineTo(x, y + cut)
    }
    c.closePath()
    c.fillStyle = fill
    c.fill()
  }
}
