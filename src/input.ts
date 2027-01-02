import { clamp } from './game/data'
import { turnRate } from './game/flight'
import type { Battle } from './game/battle'
import type { Settings } from './game/profile'
import type { SoundCue } from './game/actors'
import { Rumble } from './runtime/rumble'
import { MapCursor } from './ui/mapCursor'
import type { Guide } from './ui/options'

const down = (pad: Gamepad, i: number) => !!pad.buttons[i]?.pressed
const axis = (x: number) => (Math.abs(x) < 0.11 ? 0 : Math.sign(x) * clamp((Math.abs(x) - 0.11) / 0.89))
const gameKeys = new Set([
  'ArrowRight',
  'ArrowLeft',
  'ArrowUp',
  'ArrowDown',
  'Space',
  'KeyA',
  'KeyZ',
  'KeyN',
  'Digit1',
  'Digit2',
  'Digit3',
  'KeyD',
  'KeyW',
  'KeyS',
  'KeyJ',
  'KeyK',
  'KeyB',
  'KeyC',
  'KeyE',
  'KeyR',
  'KeyF',
  'KeyG',
  'KeyV',
  'KeyL',
  'KeyQ',
  'KeyT',
  'KeyH',
  'KeyX',
  'KeyY',
  'Tab',
  'KeyP',
  'Escape',
  'ShiftLeft',
  'ShiftRight',
  'KeyM',
  'F8',
  'F9',
  'F11',
])
const padMenus = [
  'Enter',
  'Escape',
  'KeyI',
  'KeyY',
  'KeyQ',
  'KeyE',
  '',
  '',
  '',
  'Escape',
  '',
  '',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]
const padActions = [
  'KeyE',
  'KeyR',
  'KeyF',
  'KeyQ',
  'Space',
  'ShiftLeft',
  'KeyK',
  'KeyJ',
  'Tab',
  'KeyP',
  'KeyC',
  'KeyB',
  'KeyT',
  'KeyG',
  'KeyH',
  'KeyV',
]
const continuous = new Set([
  'Space',
  'ShiftLeft',
  'KeyK',
  'KeyJ',
  'Tab',
  'KeyG',
  'KeyW',
  'KeyS',
  'KeyA',
  'KeyD',
  'KeyB',
])
export interface InputHost {
  menuKey(code: string, event?: KeyboardEvent): void
  pause(): void
  action(code: string): void
  gesture(): void
}

/** DOM events latch one-shot actions until the next physics step. Keyboard,
 * pad and touch contribute to the very same flight-control vector. */
export class PilotInput {
  private held = new Set<string>()
  private contacts = new Map<number, string>()
  private pressed = new Set<string>()
  private previousPad = 0
  private px = 0
  private py = 0
  private lastMotion = 0
  private pointerReady = false
  private pointerWanted = false
  private hadLock = false
  private fallback = false
  private active?: Battle
  private left = false
  private right = false
  private stick?: number
  private queueFire = false
  private queueSecondary = false
  private padAllowed = true
  private strafe = 0
  private throttle = 0
  private sx = 0
  private sy = 0
  private axisTouchX = 0
  private axisTouchY = 0
  private joystick?: HTMLElement
  private pad?: Gamepad
  private rumble = new Rumble()
  mouseX = 0
  mouseY = 0
  guide: Guide = matchMedia('(pointer:coarse)').matches ? 'touch' : 'keyboard'
  orbitDrag = false
  orbitX = 0
  orbitY = 0
  readonly plot = new MapCursor()
  tactical = false
  rear = false
  stickOffsetX = 0
  stickOffsetY = 0
  get steering() {
    return this.settings.controls === 'stick' || this.fallback || !this.locked
  }
  get locked() {
    return document.pointerLockElement === this.canvas
  }
  get touch() {
    return this.guide === 'touch'
  }
  get inControl() {
    return !!this.active
  }
  constructor(
    readonly canvas: HTMLCanvasElement,
    readonly settings: Settings,
    readonly host: InputHost,
  ) {
    window.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      this.host.gesture()
      if (!this.active) {
        if (e.key === 'Tab') return
        this.guide = 'keyboard'
        if (!e.repeat || e.code.startsWith('Arrow')) this.host.menuKey(e.code, e)
        return
      }
      if (!gameKeys.has(e.code)) return
      this.guide = 'keyboard'
      e.preventDefault()
      if (!e.repeat) {
        this.held.add(e.code)
        this.press(e.code)
      }
    })
    window.addEventListener('keyup', (e) => {
      this.held.delete(e.code)
    })
    document.addEventListener('pointerlockchange', () => {
      const on = this.locked
      const unexpectedlyLost = !on && this.hadLock && this.pointerWanted
      this.hadLock = on
      this.px = this.py = 0
      this.pointerReady = false
      if (on && !this.pointerWanted) document.exitPointerLock()
      if (on) this.fallback = false
      if (unexpectedlyLost && this.active) this.host.pause()
    })
    document.addEventListener('pointerlockerror', () => {
      this.fallback = true
      this.pointerReady = false
    })
    document.addEventListener('pointerdown', (e) => this.start(e), true)
    document.addEventListener('pointerup', (e) => this.release(e))
    document.addEventListener('pointercancel', (e) => {
      this.release(e)
      if (e.pointerType === 'mouse') this.left = this.right = false
    })
    // A mouse emits pointerdown/up only on the first press and final release.
    // Separate mouse events preserve both triggers when they are chorded.
    document.addEventListener('mousedown', (e) => {
      if (!this.active || e.target !== this.canvas) return
      this.guide = 'keyboard'
      if (this.readingMap()) {
        if (!this.locked) this.plot.move(e.clientX / innerWidth, e.clientY / innerHeight, false)
        if (e.button === 0 || e.button === 2) this.plot.choose(this.active, e.button === 2)
        e.preventDefault()
        return
      }
      if (e.button === 0) this.queueFire = this.left = true
      if (e.button === 2) this.queueSecondary = this.right = true
      if (e.button === 1) this.press('KeyQ')
      e.preventDefault()
    })
    document.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.left = false
      if (e.button === 2) this.right = false
    })
    // Locked browsers may suppress pointermove or coalesce it. movementX/Y
    // from mousemove works in both modes without double-reading input.
    document.addEventListener('mousemove', (e) => this.move(e))
    document.addEventListener('pointermove', (e) => this.touchMove(e))
    document.addEventListener('contextmenu', (e) => {
      if (this.active || this.orbitDrag) e.preventDefault()
    })
    document.addEventListener(
      'wheel',
      (e) => {
        if (!this.active) return
        const p = this.active.player
        if (e.deltaY) p.throttle = clamp(p.throttle - Math.sign(e.deltaY) * 0.09)
        e.preventDefault()
      },
      { passive: false },
    )
    window.addEventListener('blur', () => this.clear())
  }
  /** Request lock during the same user gesture as Launch / Resume. Flying
   * remains available through a screen-space stick in sandboxed browsers. */
  requestLock() {
    if (this.guide !== 'keyboard' || this.settings.controls !== 'relative' || this.locked) return
    if (!this.canvas.requestPointerLock) {
      this.fallback = true
      return
    }
    this.pointerWanted = true
    try {
      const attempt = this.canvas.requestPointerLock()
      attempt?.catch(() => {
        this.fallback = true
        this.pointerReady = false
      })
    } catch {
      this.fallback = true
    }
  }
  leave() {
    this.pointerWanted = false
    this.active = undefined
    if (this.locked) document.exitPointerLock()
    this.canvas.style.cursor = ''
    this.clear()
  }
  enter(b: Battle) {
    this.clear()
    this.active = b
    this.canvas.style.cursor = 'none'
    this.pointerReady = false
    this.lastMotion = 0
  }
  feedback(cue: SoundCue) {
    if (this.active && this.guide === 'controller' && this.settings.rumble)
      this.rumble.pulse(cue, this.pad?.vibrationActuator)
  }
  clear() {
    this.rumble.stop()
    this.held.clear()
    this.plot.close()
    this.contacts.clear()
    this.pressed.clear()
    this.px = this.py = 0
    this.stickOffsetX = this.stickOffsetY = 0
    this.queueFire = this.queueSecondary = false
    this.left = this.right = this.tactical = this.rear = false
    this.active?.inputs.clear()
    this.orbitDrag = false
    this.pointerReady = false
    this.axisTouchX = this.axisTouchY = 0
    this.stick = undefined
    this.joystick?.style.removeProperty('transform')
    this.joystick = undefined
  }
  private press(code: string) {
    const g = this.active
    if (!g) return
    if (code === 'Escape' || code === 'KeyP') {
      this.host.pause()
      return
    }
    if (code === 'KeyN') {
      g.inputs.navigate = true
      return
    }
    if (
      g.player.kind === 'gunship' &&
      (code === 'KeyZ' ||
        (code === 'KeyV' && g.gunner.active) ||
        code === 'Digit1' ||
        code === 'Digit2' ||
        code === 'Digit3')
    ) {
      g.inputs.seat =
        code === 'KeyZ'
          ? 'toggle'
          : code === 'KeyV'
            ? 'swap'
            : code === 'Digit1'
              ? 'pilot'
              : code === 'Digit2'
                ? 'bow'
                : 'aft'
      this.px = this.py = this.stickOffsetX = this.stickOffsetY = 0
      this.pointerReady = false
      return
    }
    if (code === 'KeyV' || code === 'KeyL' || code === 'KeyM' || code.startsWith('F')) {
      this.host.action(code)
      return
    }
    if ((code === 'KeyJ' || code === 'KeyK') && this.readingMap()) {
      this.plot.choose(g, code === 'KeyK')
      return
    }
    if (code === 'KeyJ') this.queueFire = true
    if (code === 'KeyK') this.queueSecondary = true
    if (code === 'KeyE') g.inputs.evade = true
    if (code === 'KeyC') g.inputs.order = true
    if (code === 'KeyF') g.inputs.action = true
    if (code === 'KeyR') g.inputs.pulse = true
    if (code === 'KeyQ') g.inputs.select = 'reticle'
    if (code === 'KeyT') g.inputs.select = 'threat'
    if (code === 'KeyX') g.inputs.select = 'priority'
    if (code === 'KeyH') g.inputs.select = 'objective'
    if (code === 'KeyY') g.inputs.select = 'mission'
  }
  private start(e: PointerEvent) {
    this.host.gesture()
    const el = e.target as HTMLElement
    if (e.pointerType === 'touch') this.guide = 'touch'
    else if (e.pointerType === 'mouse' && !this.active) this.guide = 'keyboard'
    if (!this.active) {
      if (el.id === 'orbit-glass') {
        this.orbitDrag = true
        this.sx = e.clientX
        this.sy = e.clientY
        el.setPointerCapture(e.pointerId)
      }
      return
    }
    const button = el.closest<HTMLElement>('[data-hold]')
    if (button) {
      e.preventDefault()
      const code = button.dataset.hold!
      button.setPointerCapture(e.pointerId)
      this.contacts.set(e.pointerId, code)
      button.classList.add('touched')
      this.pressed.add(code)
      if (!continuous.has(code) || code === 'KeyJ' || code === 'KeyK') this.press(code)
      return
    }
    if (e.pointerType === 'touch') {
      if (this.readingMap()) {
        this.plot.move(e.clientX / innerWidth, e.clientY / innerHeight, false)
        this.plot.choose(this.active, false)
        e.preventDefault()
        return
      }
      if (this.stick === undefined && e.clientX < innerWidth * 0.59) {
        this.stick = e.pointerId
        this.sx = e.clientX
        this.sy = e.clientY
        const ring = document.getElementById('flight-pad')
        if (ring) {
          ring.style.left = this.sx + 'px'
          ring.style.top = this.sy + 'px'
          this.joystick = ring.firstElementChild as HTMLElement
        }
      }
      e.preventDefault()
      return
    }
  }
  private release(e: PointerEvent) {
    this.orbitDrag = false
    const code = this.contacts.get(e.pointerId)
    this.contacts.delete(e.pointerId)
    if (code) {
      this.pressed.delete(code)
      document.querySelector('[data-hold="' + code + '"]')?.classList.remove('touched')
    }
    if (this.stick === e.pointerId) {
      this.stick = undefined
      this.axisTouchX = this.axisTouchY = 0
      this.joystick?.style.removeProperty('transform')
      const ring = document.getElementById('flight-pad')
      ring?.style.removeProperty('left')
      ring?.style.removeProperty('top')
    }
  }
  private move(e: MouseEvent) {
    this.mouseX = clamp((e.clientX / innerWidth - 0.5) * 2, -1, 1)
    this.mouseY = clamp((e.clientY / innerHeight - 0.5) * 2, -1, 1)
    if (!this.active || this.guide !== 'keyboard') return
    if (this.readingMap()) {
      if (this.locked) this.plot.move(e.movementX / innerWidth, e.movementY / innerHeight, true)
      else this.plot.move(e.clientX / innerWidth, e.clientY / innerHeight, false)
      return
    }
    if (this.steering) {
      if (Math.abs(e.movementX) + Math.abs(e.movementY) > 0) {
        this.pointerReady = true
        const span = clamp(innerHeight * 0.255, 94, 380)
        this.stickOffsetX = e.clientX - innerWidth * 0.5
        this.stickOffsetY = e.clientY - innerHeight * 0.5
        this.px = this.stickOffsetX / span
        this.py = -this.stickOffsetY / span
      }
    } else {
      const x = Number.isFinite(e.movementX) ? e.movementX : 0
      const y = Number.isFinite(e.movementY) ? e.movementY : 0
      if (!x && !y) return
      // Filter the single giant jump some window systems emit on capture.
      if (!this.lastMotion && Math.abs(x) + Math.abs(y) > 350) return
      const k = 0.00389 * this.settings.sensitivity
      this.px = clamp(this.px + x * k, -0.235, 0.235)
      this.py = clamp(this.py - y * k, -0.235, 0.235)
      this.lastMotion = performance.now()
    }
  }
  private touchMove(e: PointerEvent) {
    if (this.orbitDrag) {
      this.orbitX += e.clientX - this.sx
      this.orbitY += e.clientY - this.sy
      this.sx = e.clientX
      this.sy = e.clientY
      return
    }
    if (this.stick !== e.pointerId) return
    const dx = e.clientX - this.sx,
      dy = e.clientY - this.sy
    const len = Math.hypot(dx, dy)
    const max = clamp(Math.min(innerHeight, innerWidth) * 0.118, 34, 78)
    const norm = Math.max(len, max)
    this.axisTouchX = dx / norm
    this.axisTouchY = -dy / norm
    if (this.joystick)
      this.joystick.style.transform =
        'translate(' + this.axisTouchX * max + 'px,' + -this.axisTouchY * max + 'px)'
  }

  poll() {
    if (!this.padAllowed || !navigator.getGamepads) return
    let pads: (Gamepad | null)[]
    try {
      pads = navigator.getGamepads()
    } catch {
      this.padAllowed = false
      return
    }
    const pad = (this.pad = pads[0] || pads[1] || pads[2] || pads[3] || undefined)
    if (!pad) {
      if (this.guide === 'controller') {
        this.guide = 'keyboard'
        this.rumble.stop()
      }
      this.previousPad = 0
      return
    }
    let mask = 0
    const playing = this.active
    for (let i = 0; i < Math.min(16, pad.buttons.length); i++) if (down(pad, i)) mask |= 1 << i
    const edge = mask & ~this.previousPad
    this.previousPad = mask
    if (!edge) {
      if (playing && this.guide !== 'controller' && pad.axes.some((a) => Math.abs(a) > 0.3))
        this.guide = 'controller'
      return
    }
    this.guide = 'controller'
    this.host.gesture()
    for (let i = 0; i < 16; i++) {
      if (!(edge & (1 << i))) continue
      if (playing) {
        const code =
          down(pad, 8) && i === 3
            ? 'KeyY'
            : down(pad, 8) && i === 12
              ? 'KeyX'
              : down(pad, 8) && i === 15
                ? 'KeyZ'
                : down(pad, 8) && i === 14
                  ? 'KeyN'
                  : padActions[i]
        if (code && (!continuous.has(code) || code === 'KeyJ' || code === 'KeyK')) this.press(code)
      } else if (padMenus[i]) this.host.menuKey(padMenus[i])
    }
  }
  private has(key: string) {
    return this.held.has(key) || this.pressed.has(key)
  }
  private readingMap() {
    return this.has('Tab') || (!!this.pad && down(this.pad, 8))
  }
  read(dt: number) {
    const game = this.active
    if (!game?.controlsEnabled) return
    const i = game.inputs,
      p = game.player
    const pad = this.pad
    let yaw = 0,
      pitch = 0
    const map = this.readingMap()
    if (map !== this.tactical) {
      this.tactical = map
      this.px = this.py = this.stickOffsetX = this.stickOffsetY = 0
      this.pointerReady = false
      this.queueFire = this.queueSecondary = this.left = this.right = false
      if (!map) this.plot.close()
      else if (this.guide !== 'touch' && !this.plot.visible) {
        if (this.guide === 'keyboard' && !this.locked)
          this.plot.move(0.5 + this.mouseX * 0.5, 0.5 + this.mouseY * 0.5, false)
        else this.plot.move(0.5, 0.5, false)
      }
    }
    this.strafe = this.throttle = 0
    if (pad) {
      yaw = axis(pad.axes[0] || 0)
      pitch = axis(-pad.axes[1] || 0)
      this.strafe = axis(pad.axes[2] || 0)
      this.throttle = axis(-pad.axes[3] || 0)
    }
    i.brake = this.has('Space') || (!!pad && down(pad, 4))
    i.boost = this.has('ShiftLeft') || this.has('ShiftRight') || (!!pad && down(pad, 5))
    if (this.guide === 'keyboard') {
      if (this.steering) {
        if (this.pointerReady) {
          const magnitude = Math.hypot(this.px, this.py)
          const amp = clamp((magnitude - 0.052) * this.settings.sensitivity)
          const scale = amp ** 1.29 / Math.max(0.0001, magnitude)
          yaw += this.px * scale
          pitch += this.py * scale
        }
      } else if (this.px || this.py) {
        const turn = game.gunner.active ? game.gunner.rate : turnRate(p, i.boost, i.brake)
        const capacity = dt * turn
        const length = Math.hypot(this.px, this.py)
        const fraction = Math.min(capacity / length, 0.72)
        yaw += (this.px * fraction) / capacity
        pitch += (this.py * fraction) / capacity
        const residual = (1 - fraction) * (performance.now() - this.lastMotion > 43 ? 0.58 : 1)
        this.px = Math.abs(this.px) < 0.00006 ? 0 : this.px * residual
        this.py = Math.abs(this.py) < 0.00006 ? 0 : this.py * residual
      }
    }
    yaw += this.axisTouchX
    pitch += this.axisTouchY
    const keyX = Number(this.has('ArrowRight')) - Number(this.has('ArrowLeft'))
    const keyY = Number(this.has('ArrowUp')) - Number(this.has('ArrowDown'))
    if (map) {
      // The map advances at 38% speed, the cursor still crosses a screen
      // in about 1.3 seconds of wall time. Leave throttle and brake usable.
      const dx = keyX || yaw,
        dy = keyY || pitch
      if (dx || dy) this.plot.move(dx * dt * 1.86, (-dy * dt * 1.86 * innerWidth) / innerHeight, true)
      i.yaw = i.pitch = 0
    } else {
      i.yaw = keyX || clamp(yaw, -1, 1)
      i.pitch = (keyY || clamp(pitch, -1, 1)) * (this.settings.invert ? -1 : 1)
    }
    i.roll = Number(this.has('KeyD')) - Number(this.has('KeyA')) || this.strafe
    i.power = Number(this.has('KeyW')) - Number(this.has('KeyS')) || this.throttle
    i.recall = this.has('KeyG') || (!!pad && down(pad, 13))
    i.fire = this.queueFire || this.left || this.has('KeyJ') || (!!pad && down(pad, 7))
    i.secondary = this.queueSecondary || this.right || this.has('KeyK') || (!!pad && down(pad, 6))
    this.queueFire = this.queueSecondary = false
    this.rear = !game.gunner.active && (this.has('KeyB') || (!!pad && down(pad, 11)))
    if (map) i.fire = i.secondary = this.rear = false
  }
}
