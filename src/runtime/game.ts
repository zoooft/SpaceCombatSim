import { PerspectiveCamera, type Vector3 } from 'three'
import { PaintShop } from '../art/materials'
import { Airframes } from '../art/library'
import { Showcase } from '../art/showcase'
import { Capitals } from '../art/capitals'
import { BattleView } from '../art/battleview'
import { Effects } from '../art/effects'
import { releaseBindings } from '../art/recovery'
import { Hangar } from '../art/hangar'
import { Mixer } from '../sound/mixer'
import type { Callout } from '../sound/radio'
import { LaunchTarget } from '../game/planning'
import { Profile, type Settings } from '../game/profile'
import { Battle } from '../game/battle'
import type { Effect, Signals, SoundCue, HitLayer } from '../game/actors'
import { type ShipClass, type Side, type Level, STEP, clamp } from '../game/data'
import { PilotInput, type InputHost } from '../input'
import { HUD } from '../ui/hud'
import { Screen } from './frames'
import { Deck, type Page } from './menu'
import { deploymentTick } from '../ui/deployment'
import { updateBriefing } from '../ui/briefing'
import { touchPanel, updateTouch } from '../ui/touch'

const launchCall: Record<Level, Callout> = { 1: 'blockade', 2: 'carriers', 3: 'citadel', 4: 'reckoning' }

/** Orchestrates presentation and input around the fixed-step simulation.
 * In particular, a carrier visit is a menu change, never a new Battle. */
export class Game implements Signals, InputHost {
  readonly profile = new Profile()
  readonly designation = new LaunchTarget()
  readonly settings: Settings = this.profile.settings
  readonly device: Screen
  readonly paint = new PaintShop()
  readonly frames = new Airframes(this.paint)
  readonly yard = new Capitals(this.paint)
  readonly gallery = new Showcase(this.frames)
  readonly camera = new PerspectiveCamera(48, 1, 0.2, 8000)
  readonly hud: HUD
  readonly menu: Deck
  readonly input: PilotInput
  readonly audio = new Mixer(this.settings)
  private hold?: Hangar
  private effects?: Effects
  private presentation: 'title' | 'deck' | 'flight' = 'title'
  private clock = 0
  private accum = 0
  private last = 0
  private refresh = 0
  private wake = true
  private appFrame = 0
  private activeTime = 0
  private cycleId = 0
  private touch = false
  private refreshTouch = 0
  private firstCall = false
  private initialized = false
  private recovery?: Promise<void>
  private interruptedLaunch = false
  private cameraPreference = false
  private lastPhase = ''
  private preparing?: Promise<void>
  private lastShip = 0
  private physicalTime = 0
  readonly manual: boolean
  paused = false
  ready = false
  busy = false
  level: Level = 1
  kind: ShipClass = 'strike'
  battle?: Battle
  view?: BattleView
  constructor(canvas: HTMLCanvasElement, gauges: HTMLCanvasElement, deck: HTMLElement) {
    this.device = new Screen(canvas, this.settings)
    if (this.device.software) {
      this.paint.useSoftware()
      this.gallery.sky.software = true
    }
    this.manual = new URLSearchParams(location.search).get('test') === '1'
    this.hud = new HUD(gauges, this.device.software)
    this.input = new PilotInput(canvas, this.settings, this)
    this.menu = new Deck(deck, this)
    this.resize()
    window.addEventListener('resize', () => this.resize())
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.battle?.live && !this.manual) this.pause()
      if (document.hidden && this.busy) this.interruptedLaunch = true
      this.audio.hold(this.paused || !!this.recovery, document.hidden)
      this.last = 0
    })
    // Three rebuilds its GPU objects on restore. Keep the campaign and the
    // clock intact, including a launch still waiting for its shader programs.
    let restored: (() => void) | undefined
    const signal = document.createElement('section')
    signal.className = 'power-up'
    signal.id = 'signal-lost'
    signal.setAttribute('role', 'status')
    signal.innerHTML =
      '<strong>Signal lost</strong><progress aria-label="Restoring graphics"></progress><p>Waiting for graphics to recover. Flight is suspended.</p>'
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault()
      if (this.recovery) return
      this.recovery = new Promise<void>((resolve) => {
        restored = resolve
      })
      this.interruptedLaunch = this.busy
      this.pause()
      this.input.leave()
      this.audio.hold(true)
      releaseBindings(this.view?.scene)
      this.view?.debris.releaseLods()
      releaseBindings(this.hold?.scene)
      releaseBindings(this.gallery.scene)
      deck.inert = true
      document.body.append(signal)
    })
    canvas.addEventListener('webglcontextrestored', () => {
      signal.remove()
      deck.inert = false
      this.recovery = undefined
      this.last = 0
      this.resize()
      this.audio.hold(this.paused)
      restored?.()
      restored = undefined
    })
  }
  get page() {
    return this.menu.page
  }
  get loading() {
    return this.busy || !!this.preparing
  }
  async init() {
    const faces = [
      '600 20px "Barlow Condensed"',
      '700 32px "Barlow Condensed"',
      '500 14px "IBM Plex Mono"',
      '550 16px "Space Grotesk Variable"',
    ]
    const fonts = Promise.all(faces.map((face) => document.fonts.load(face))).catch(() => {})
    await Promise.all([this.gallery.init(), fonts])
    if (this.recovery) await this.recovery
    this.gallery.lightSet()
    this.initialized = true
    this.ready = true
    this.menu.open('home')
    this.draw(0, 1)
    this.last = 0
    requestAnimationFrame(this.loop)
  }
  private resize() {
    if (this.recovery) return
    const aspect = innerWidth / innerHeight
    this.camera.aspect = aspect
    this.camera.updateProjectionMatrix()
    this.device.resize()
    this.hud.resize()
    this.hold?.resize(aspect)
    this.view?.resize(aspect)
    this.wake = true
  }
  gesture() {
    if (!this.recovery) this.audio.unlock()
  }
  persist() {
    this.profile.save()
  }
  call(key: Callout) {
    if (this.firstCall && key === launchCall[this.level]) return
    return this.audio.call(key)
  }
  cue(name: SoundCue, p?: Vector3) {
    if (this.firstCall) return
    this.audio.cue(name, this.battle, p)
    if (!p) this.input.feedback(name)
  }
  fx(type: Effect, p: Vector3, r: number, s: Side, target?: Vector3) {
    this.effects?.add(type, p, r, s, target, this.battle?.player.p)
  }
  notice(text: string, tone?: 'danger' | 'normal' | 'reward', valid?: () => boolean) {
    this.hud.notice(text, tone, valid)
  }
  hurt(intensity: number, from: Vector3, shield: boolean) {
    if (this.effects) this.effects.shake = Math.max(this.effects.shake, intensity * 0.94)
    if (this.battle) this.hud.hurt(intensity, from, shield, this.battle.player.p)
  }
  confirm(amount: number, kill: boolean, layer: HitLayer) {
    this.hud.confirm(kill, amount, layer)
    this.cue(kill && layer === 'craft' ? 'ace' : 'hit')
  }
  action(code: string) {
    if (code === 'KeyV' && this.view) {
      this.cameraPreference = !this.cameraPreference
      this.view.chase.nose = this.cameraPreference
      this.view.chase.reset()
      const nose = this.cameraPreference
      this.notice(
        nose ? 'Nose camera' : 'Chase camera',
        'normal',
        () => this.cameraPreference === nose && !this.battle?.gunner.active,
      )
    }
    if (code === 'KeyL') {
      this.settings.autoLevel = !this.settings.autoLevel
      this.persist()
      const level = this.settings.autoLevel
      this.notice(
        'Auto-level  ·  ' + (level ? 'On' : 'Off'),
        'normal',
        () => this.settings.autoLevel === level,
      )
    }
    if (code === 'F8') {
      this.settings.stats = !this.settings.stats
      this.persist()
    }
    if (code === 'KeyM') {
      this.menu.mute()
      const muted = this.settings.muted
      this.notice(muted ? 'Sound muted' : 'Sound on', 'normal', () => this.settings.muted === muted)
    }
    if (code === 'F11') this.menu.fullscreen()
  }
  menuKey(code: string, e?: KeyboardEvent) {
    if (!this.recovery) this.menu.key(code, e)
  }
  private closeBattle() {
    this.cycleId++
    this.paused = false
    this.audio.hold(false)
    this.audio.clearRadio()
    this.input.leave()
    this.hud.canvas.hidden = true
    this.effects = undefined
    this.view?.dispose()
    this.view = undefined
    this.battle = undefined
    this.designation.clear()
    this.firstCall = false
    this.hud.reset()
    this.preparing = undefined
    this.busy = false
    this.device.mode(false)
    this.last = 0
  }
  private useTitle(b?: Battle) {
    this.presentation = 'title'
    this.gallery.scene.add(this.gallery.sky.root)
    void this.gallery
      .present(!b ? 'title' : b.won ? 'return' : 'loss', b?.player.kind ?? 'strike')
      .then(() => {
        this.wake = true
      })
    this.wake = true
  }
  lobby(page: 'home' | 'missions') {
    this.closeBattle()
    this.useTitle()
    this.audio.score('overture')
    void this.gallery.sky.load(1).then(() => {
      this.wake = true
    })
    this.menu.open(page)
  }
  async prep(level: Level, force?: ShipClass) {
    if (!this.ready || this.busy || level > this.profile.progress.unlocked) return
    this.closeBattle()
    this.level = level
    const saved = this.profile.progress
    const opening = this.profile.commissionsGunship(level) ? 'gunship' : saved.ship
    this.kind = force || (level === 1 && opening === 'gunship' ? 'strike' : opening)
    this.audio.score('overture')
    const scene = (this.hold ??= new Hangar(this.frames, this.gallery.sky))
    scene.resize(innerWidth / innerHeight)
    const id = this.cycleId
    // The deck is interactive throughout streaming. A pilot may choose a
    // different airframe or launch before the orbital backdrop finishes.
    this.presentation = 'deck'
    scene.enter()
    this.menu.open('hangar')
    this.preparing = scene.prepare(this.kind, level)
    await this.preparing
    if (id !== this.cycleId) return
    this.preparing = undefined
    this.wake = true
    this.last = 0
  }
  async choose(kind: ShipClass) {
    if (this.busy || !this.hold || kind === this.kind || (this.level === 1 && kind === 'gunship')) return
    if (this.battle && !this.battle.roster.available(kind, 0)) return
    this.kind = kind
    this.menu.updateShip()
    await this.hold.select(kind)
    this.wake = true
  }
  async launch() {
    if (this.recovery || this.busy || !this.ready || this.page !== 'hangar') return
    const current = this.battle
    const kind = this.kind
    if (current && (!current.inHangar || current.player.respawn > 0 || !current.roster.available(kind, 0)))
      return
    this.busy = true
    this.interruptedLaunch = false
    this.input.requestLock()
    const version = this.cycleId
    this.menu.open('loading')
    if (this.preparing) await this.preparing
    if (this.recovery) await this.recovery
    if (this.cycleId !== version) return
    if (!current) {
      this.hud.reset()
      this.firstCall = true
      this.audio.clearRadio()
      const p = this.profile.progress
      p.selected = this.level
      p.ship = kind
      this.persist()
      const b = (this.battle = new Battle(this.level, kind, p, this.settings, this))
      this.designation.apply(b)
      this.effects = new Effects()
      const v = (this.view = new BattleView(b, this.frames, this.yard, this.gallery.sky, this.effects))
      this.device.mode(true)
      v.resize(innerWidth / innerHeight)
      await v.init()
      if (this.recovery) await this.recovery
      if (this.cycleId !== version) return
      v.enter()
      // Compile hidden variants (especially gas and shield effects) while
      // the launch plate is still on screen. No physics tick runs here.
      const d = this.device
      // Some WebGL 2 drivers have no asynchronous compilation extension.
      // Use Three's synchronous path there while the launch plate is visible.
      const warmShaders = () =>
        d.renderer.extensions.has('KHR_parallel_shader_compile')
          ? d.renderer.compileAsync(v.scene, v.camera)
          : d.renderer.compile(v.scene, v.camera)
      this.effects.gas.prime(d.renderer)
      if (d.software && d.lite && this.settings.quality === 'auto') {
        // Jump and destruction cutaways switch to coated models. Compile
        // and upload those buffers now to avoid a hitch at the first jump.
        v.frame(0, 0, 1, d.height, d.ratio, false)
        await warmShaders()
        if (this.recovery) await this.recovery
        if (this.cycleId !== version) return
        d.renderer.render(v.scene, v.camera)
      }
      v.frame(0, 0, 1, d.height, d.ratio, d.lite)
      await warmShaders()
      if (this.recovery) await this.recovery
      if (this.cycleId !== version) return
      this.presentation = 'flight'
      d.renderer.render(v.scene, v.camera)
      this.firstCall = false
      this.audio.score(
        this.level <= 2 ? 'sortie' : 'siege',
        this.level === 2 ? 25 : this.level === 4 ? 48 : 0,
      )
      this.call(launchCall[this.level])
      this.cue('deployed')
      this.activeTime = 0
      this.device.log.reset()
    } else {
      await this.view!.squadrons.prepare(kind)
      if (this.recovery) await this.recovery
      if (this.cycleId !== version) return
      if (!current.launch(kind)) {
        this.busy = false
        this.input.leave()
        this.menu.open('hangar')
        return
      }
      this.hud.reset()
      this.designation.apply(current)
      this.view!.enter()
      this.device.mode(true)
    }
    this.busy = false
    this.lastShip = this.battle!.player.gen
    this.lastPhase = 'combat'
    this.switchToFlight()
    if (this.interruptedLaunch || (document.hidden && !this.manual)) this.pause()
  }

  private switchToFlight() {
    const b = this.battle!,
      view = this.view!
    this.presentation = 'flight'
    this.paused = false
    this.audio.hold(false)
    this.device.mode(true, b.phase !== 'combat')
    view.chase.nose = this.cameraPreference
    view.chase.reset()
    if (!this.input.inControl) this.input.enter(b)
    else this.input.clear()
    this.menu.open('flight')
    this.hud.canvas.hidden = false
    this.refreshTouch = 0
    this.touch = this.input.touch
    this.menu.element.innerHTML = this.touch && b.controlsEnabled ? touchPanel(b.player.kind) : ''
    this.wake = true
    this.last = 0
    this.accum = 0
  }
  private visit() {
    const b = this.battle!
    this.input.leave()
    this.device.mode(false)
    this.hud.canvas.hidden = true
    this.kind = b.roster.available(b.player.kind, 0) ? b.player.kind : 'strike'
    const bay = this.hold!
    this.presentation = 'deck'
    bay.enter()
    void bay.select(this.kind)
    this.menu.open('hangar')
    this.wake = true
    this.refresh = 0
  }
  pause() {
    if (!this.battle?.live || this.busy || this.paused) return
    this.paused = true
    this.audio.hold(true)
    this.input.leave()
    this.hud.canvas.hidden = true
    this.menu.open('pause')
  }
  resume() {
    const b = this.battle
    if (!this.paused || !b || this.recovery) return
    this.paused = false
    this.audio.hold(false)
    if (b.inHangar) this.menu.open('hangar')
    else {
      this.input.requestLock()
      this.switchToFlight()
    }
    this.last = 0
  }
  private report() {
    const b = this.battle!
    this.input.leave()
    this.hud.canvas.hidden = true
    this.useTitle(b)
    this.device.mode(false)
    this.audio.score(b.won ? 'return' : 'overture')
    this.menu.open('outcome')
    this.wake = true
  }
  private sync() {
    const b = this.battle
    if (!b || this.busy || this.paused || this.page === 'outcome' || this.page === 'recorder') return
    if (!b.live) {
      this.report()
      return
    }
    const entered = this.lastPhase !== b.phase
    this.lastPhase = b.phase
    if (b.inHangar && this.presentation === 'flight') this.visit()
    else if (!b.inHangar && (entered || this.lastShip !== b.player.gen)) {
      this.lastShip = b.player.gen
      if (this.presentation !== 'flight') {
        this.view!.enter()
        if (!this.input.inControl && b.controlsEnabled) this.input.requestLock()
      }
      this.switchToFlight()
    }
    if (this.page === 'briefing' && b.time >= this.refresh) {
      updateBriefing(b)
      this.refresh = b.time + 0.24
    }
    if (this.page === 'hangar' && b.time >= this.refresh) {
      deploymentTick(this.kind, b, this.designation)
      this.refresh = b.time + 0.103
    }
  }
  /** A single step follows the same order in production and diagnostics. */
  step(readInput = true) {
    const b = this.battle
    if (this.busy || this.paused || !b?.live) return
    if (readInput) this.input.read(STEP)
    // Counters are throttled. Launch and craft availability must still
    // change on the same simulation tick as the corresponding cooldown.
    const respawning = b.inHangar && b.player.respawn > 0
    const rebuilding = b.inHangar && b.roster.rebuild[0] > 0
    b.tick()
    if ((respawning && !b.player.respawn) || (rebuilding && !b.roster.rebuild[0])) this.refresh = 0
    this.effects!.advance(b, STEP)
    this.hud.tick(b, STEP)
    this.sync()
  }
  private drawWorld(dt: number, alpha: number) {
    const d = this.device,
      view = this.view!
    view.chase.rear = this.input.rear
    view.frame(this.activeTime, dt, alpha, d.height, d.ratio, d.lite)
    d.renderer.render(view.scene, view.camera)
  }
  draw(dt: number, alpha: number) {
    const d = this.device
    if (!this.initialized) return
    if (this.menu.recon) {
      this.menu.recon.draw()
    } else if (this.presentation === 'flight' && this.view) {
      this.drawWorld(dt, alpha)
      if (this.page === 'flight') {
        if (this.touch !== this.input.touch) {
          this.refreshTouch = 0
          this.touch = this.input.touch
          this.menu.element.innerHTML = this.touch ? touchPanel(this.kind) : ''
        }
        if (this.touch) {
          const panel = this.menu.element.firstElementChild
          panel?.classList.toggle('reading', this.input.tactical)
          if (panel && this.activeTime >= this.refreshTouch) {
            updateTouch(panel, this.view.battle.player, this.view.battle.gunner.active)
            this.refreshTouch = this.activeTime + 0.09
          }
        }
        this.hud.draw(this.view, this.input, this.audio)
      }
    } else if (this.presentation === 'deck' && this.hold) {
      const h = this.hold,
        i = this.input
      h.dragging = i.orbitDrag
      if (i.orbitX || i.orbitY) {
        if (this.menu.fitting) this.menu.equipment(0)
        h.drag(i.orbitX, i.orbitY)
      }
      i.orbitX = i.orbitY = 0
      h.frame(this.clock, dt, d.ratio, d.height, this.menu.fitting, this.settings.reducedMotion)
      if (this.menu.fitting) this.menu.pointAt(h.inspection.pin.x, h.inspection.pin.y)
      d.renderer.render(h.scene, h.camera)
    } else {
      const hero = this.gallery
      this.paint.tick(this.clock)
      const parallax = this.settings.reducedMotion ? 0 : 1
      hero.frame(
        this.camera,
        this.clock,
        dt,
        this.input.mouseX * parallax,
        this.input.mouseY * parallax,
        d.ratio,
        d.height,
      )
      d.renderer.render(hero.scene, this.camera)
    }
    this.wake = false
  }
  private loop = (now: number) => {
    requestAnimationFrame(this.loop)
    if (document.hidden || !this.initialized || this.recovery) return
    const start = performance.now()
    const delta = this.last ? now - this.last : 0
    this.last = now
    const elapsed = clamp(delta / 1000, 0, 0.24)
    this.input.poll()
    const b = this.battle
    const playing = !this.paused && !this.busy && b?.live
    const advance = !this.manual && playing
    this.physicalTime = 0
    this.audio.tick(b, elapsed)
    if (advance) {
      const t0 = performance.now()
      const rate = this.input.tactical ? 0.38 : 1
      const dt = elapsed * rate
      this.accum += dt
      this.activeTime += dt
      while (this.accum >= STEP) {
        this.accum -= STEP
        this.step()
      }
      this.physicalTime = performance.now() - t0
    }
    this.clock += elapsed
    if (this.busy && this.page === 'loading') return
    // Static overlays reuse their last background. Menus idle at 30 Hz,
    // and the live cockpit renders on every available refresh.
    const overlay =
      this.page !== 'flight' && this.page !== 'home' && this.page !== 'hangar' && this.page !== 'outcome'
    const rapid = (this.page === 'flight' && !this.manual) || this.input.orbitDrag
    const idle = this.device.software ? 280 : 30
    if (!(
      this.wake ||
      rapid ||
      (!this.manual && !overlay && this.page !== 'flight' && now - this.appFrame >= idle)
    ))
      return
    // The deck animates on actual presentation time. On a slow device
    // many animation callbacks can pass between two menu draws.
    const visualDelta =
      this.page === 'hangar' ? clamp((now - this.appFrame) / 1000, 0, 0.3) : Math.min(0.09, elapsed)
    this.appFrame = now
    this.draw(visualDelta, advance ? this.accum / STEP : 1)
    if (advance && this.page === 'flight' && delta > 0 && b.controlsEnabled) {
      const r = this.device.renderer.info.render
      const slots = b.roster.slots(0, false) + b.roster.slots(1, false)
      this.device.log.append(
        delta,
        performance.now() - start,
        this.physicalTime,
        r.calls,
        r.triangles,
        slots,
        b.ordnance.active.length,
      )
    }
    this.device.budget(delta, now)
  }
  renderSample(dt = 1 / 60) {
    this.activeTime += dt
    this.draw(dt, 1)
  }
  refreshBackground() {
    this.wake = true
  }
  navigate(page: Page) {
    this.menu.open(page)
  }
}
