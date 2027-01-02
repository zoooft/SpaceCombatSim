import type { Game } from '../runtime/game'
import { AttackLane } from '../game/planning'
import { approachDisplay } from './approachDisplay'
import { Survey } from '../art/survey'
import { sector, type Hardpoint, type System } from '../game/capital'
import { hullLengths } from '../game/hullPlans'
import { clamp } from '../game/data'
import { scaleLabel } from './schematics'
import { hullValue } from './telemetry'
import { action, legend, mast, number } from './structure'
import { icon } from './icons'

const order: System[] = ['shield', 'battery', 'defense', 'hangar', 'engine', 'bridge', 'core']
const badges = ['shield', 'primary', 'target', 'home', 'speed', 'compass', 'node']
const tips: Record<System, string> = {
  shield: 'Fly inside to hit generators. A depleted field reboots in 30s if a generator survives.',
  battery: 'Kill this gun during the 3.6s charge to cancel its next shot against Atlas.',
  defense:
    'Silence this gun to clear a safer approach for your slow bombers. Even light guns penetrate its housing.',
  hangar: 'Wreck this bay to stop its launches. Once the last bay closes, no enemy ship can return.',
  engine: 'Hit this bank from astern to slow the ship. With no drives it coasts at 3% thrust and loses hull.',
  bridge: 'Take out the command deck to interrupt the ship’s heavy broadsides.',
  core: 'Clear the required defenses, then destroy the exposed core to sink the ship.',
}
const friendly: Record<System, string> = {
  shield: 'Each emitter supplies half of Atlas’s field. Protect both from bomber runs and main guns.',
  battery: 'This battery can break seals. Keep it firing to direct fleet salvos from any distance.',
  defense: 'These guns protect the flight deck. Clear attacking bombers to keep them firing.',
  hangar: 'Fly through the blue gate to repair, rearm and switch ships. Hold G to recall from range.',
  engine: 'Each bank lost slows Atlas. Once all three fail the carrier drifts and loses hull.',
  bridge: 'Protect the bridge. Losing it interrupts heavy fire support from Atlas.',
  core: 'If the reactor falls, the battle is lost. Recall your wing to guard Atlas.',
}
function tip(p: Hardpoint) {
  const c = p.cap
  if (!c.team) return friendly[p.system]
  if (c.kind === 'dreadnought') {
    if (p.system === 'shield')
      return c.level === 1
        ? 'Drain the field to force a jump, or cross it. Each generator has two seals for allied siege weapons.'
        : 'This emitter powers one third of the shield. Escort allied bombers to break its two seals.'
    if (c.level === 1 && p.system === 'core')
      return 'Harbinger jumps as soon as its field collapses. You can only reach the reactor in the final sector.'
    if (c.level === 1 && p.system === 'hangar')
      return 'The entire blockade relies on this one hangar. Disable it or force the flagship to retreat.'
    if (p.system === 'core')
      return 'The last three seals protect 51% of this reactor. Cover allied bombers until they breach it.'
    if (p.system === 'bridge') return 'Destroy the bridge to cut fire control and silence all heavy guns.'
  }
  if (c.holding && p.system === 'core')
    return 'Hit Sable before the jump to soften its defenses. Once Harbinger leaves, clearing its marked systems opens the core.'
  if (c.kind === 'carrier' && p.system === 'hangar')
    return 'Disable either bay to end repairs and launches here. The other carrier can still send replacements.'
  if (c.station) {
    if (p.system === 'defense' && !p.ventral)
      return 'Destroy the four upper flak guns to shut down the ion pulse grid.'
    if (p.system === 'core')
      return 'Enter the open trench from either end and fly between the walls to cool and rearm.'
  }
  if (c.kind === 'corvette' && p.system === 'battery' && c.level === 1)
    return 'After the jump this gun fires on Atlas every 9–12s. Cross the field to take it out early.'
  if (p.ventral)
    return 'This gun covers the underside. Sweep below the keel to open a low approach for your bombers.'
  return tips[p.system]
}

/** A dry copy of the fleet lets pilots inspect the design even if a living
 * instance has already jumped or split. No live actor or material is cloned. */
export class Recon {
  private fleet
  readonly lane = new AttackLane()
  private overlay = false
  private selectedHP = -1
  private pick?: HTMLButtonElement
  readonly model: Survey
  private types: System[]
  private layer!: HTMLCanvasElement
  private root!: HTMLElement
  private readonly wake = () => this.g.refreshBackground()
  constructor(
    private readonly g: Game,
    readonly index: number,
  ) {
    this.fleet = sector(g.level)
    const c = this.fleet[index]
    this.types = order.filter((s) => c.live(s))
    this.model = new Survey(c, g.yard, this.wake)
    const planned = c.points.find((q) => g.designation.marked(q))
    if (planned) this.model.point = planned
  }
  get total() {
    return this.fleet.length
  }
  markup() {
    const c = this.model.ship
    const tabs = this.fleet
      .map(
        (u, i) =>
          `<button class="micro" data-action="reconShip" data-id="${i}" aria-pressed="${c === u}">${u.name}</button>`,
      )
      .join('')
    const rows = this.types
      .map(
        (s) =>
          `<button data-action="mount" data-id="${s}">${icon(badges[order.indexOf(s)])}<span>${s === 'engine' ? 'Engine banks' : c.find(s)!.name}</span><i class="spacer"></i><b>×${c.live(s)}</b></button>`,
      )
      .join('')
    const live = this.g.battle ? '<span class="battle-live micro"><i></i>Live battle</span>' : ''
    return `<section class="screen page recon ${c.team ? 'hostile' : 'allied'}" aria-label="Fleet reconnaissance">
      ${mast('Fleet recon', this.g.profile, '<div class="intel-tabs">' + tabs + '</div>', live)}
      <div class="recon-grid">
       <aside>
        <div class="r-title"><span class="micro">${c.label} &nbsp; / &nbsp; ${scaleLabel(c)}</span><h1>${c.name}</h1></div>
        <nav class="r-systems" aria-label="Subsystems">${rows}</nav>
        <div class="r-notes" aria-live="polite"></div>
       </aside>
       <div class="scanner">
        <canvas class="glass" aria-label="Rotate the model by dragging. Select any mount to inspect."></canvas>
        <div class="r-scale micro"></div>
        <div class="r-controls">
         <button data-action="magnify" data-id="-1" aria-label="Zoom out">−</button>
         <button data-action="orient" title="Reset view" aria-label="Reset view">${icon('reload')}</button>
         <button data-action="magnify" data-id="1" aria-label="Zoom in">+</button>
        </div>
        <div class="r-instruction micro">${icon('inspect')} Drag to rotate</div>
        <div class="r-mount">
         <button data-action="indexPoint" data-id="-1" aria-label="Previous mount">${icon('chev')}</button>
         <span class="micro"></span>
         <button data-action="indexPoint" data-id="1" aria-label="Next mount">${icon('chev')}</button>
        </div>
       </div>
      </div>
      <footer class="actions">
       <div class="legends micro">${legend('← →', 'Ship')}${legend('↑ ↓', 'System')}${legend('Q E', 'Mount')}</div>
       <span class="spacer"></span>
       ${c.team ? action('designate', 'Mark target', 'compass', this.g.input.guide === 'controller' ? 'X' : 'F') : ''}
       ${action('inspect', 'Inspect mount', 'target', 'Enter')}
       ${action('back', 'Briefing', 'back', 'Esc', true)}
      </footer>
    </section>`
  }
  bind(root: HTMLElement) {
    this.root = root
    this.pick = root.querySelector<HTMLButtonElement>('[data-action="designate"]') ?? undefined
    this.layer = root.querySelector<HTMLCanvasElement>('.glass')!
    const a = this.layer
    let mx = 0,
      my = 0,
      moved = 0,
      id = -1
    a.onpointerdown = (e) => {
      if (id >= 0) return
      a.setPointerCapture(e.pointerId)
      id = e.pointerId
      mx = e.clientX
      my = e.clientY
      moved = 0
    }
    a.onpointermove = (e) => {
      if (e.pointerId !== id) return
      const x = e.clientX - mx,
        y = e.clientY - my
      mx += x
      my += y
      moved += Math.abs(x) + Math.abs(y)
      if (moved > 4) {
        this.model.orbit(-x * 0.009, y * 0.009)
        this.wake()
      }
    }
    a.onpointercancel = (ev) => {
      if (ev.pointerId === id) id = -1
    }
    a.onpointerup = (e) => {
      if (e.pointerId !== id) return
      id = -1
      if (moved > 4) return
      const b = a.getBoundingClientRect()
      const p = this.model.nearest(e.clientX - b.left, e.clientY - b.top)
      if (!p) return
      if (this.model.point === p) this.model.inspect()
      else this.model.point = p
      this.g.audio.ui('click')
      this.update()
    }
    a.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault()
        this.model.magnify(Math.exp(clamp(-e.deltaY * 0.002, -0.65, 0.65)))
        this.update()
      },
      { passive: false },
    )
    this.update()
  }
  act(name: string, id = '') {
    const m = this.model
    if (name === 'designate') {
      const live = this.livePoint
      if (m.zoom > 1.05) this.lane.probe(live, m.bearing(), this.g.kind, this.g.battle?.caps ?? this.fleet)
      this.g.designation.toggle(live, m.zoom > 1.05 && this.lane.state === 'clear' ? m.outward : undefined)
    }
    if (name === 'mount') {
      if (m.point.system === id) this.cycle(1)
      else m.point = m.ship.find(id as System)!
    }
    if (name === 'indexPoint') this.cycle(Number(id))
    if (name === 'magnify') m.magnify(Number(id) > 0 ? 1.47 : 1 / 1.47)
    if (name === 'orient') m.reset()
    if (name === 'inspect') m.inspect()
    this.update()
  }
  select(dir: number) {
    const list = this.types,
      index = list.indexOf(this.model.point.system)
    this.act('mount', list[(index + dir + list.length) % list.length])
  }
  private cycle(dir: number) {
    const m = this.model,
      list = m.ship.points.filter((p) => p.system === m.point.system)
    m.point = list[(list.indexOf(m.point) + dir + list.length) % list.length]
  }
  private get livePoint() {
    const p = this.model.point
    return this.g.battle?.caps[this.index]?.points.find((q) => q.id === p.id) ?? p
  }
  private paintLabel(live: Hardpoint) {
    const r = this.root,
      p = this.model.point
    const visible = !!p.team && this.model.zoom > 1.05
    this.overlay = visible
    this.selectedHP = live.alive ? Math.ceil(live.hp) : -1
    r.querySelector('.scanner')!.classList.toggle('lane', visible)
    if (!this.pick) return
    const marked = this.g.designation.marked(live)
    const available = live.vulnerable
    this.pick.disabled = !available && !marked
    this.pick.setAttribute('aria-pressed', String(marked))
    this.pick.title = marked
      ? 'Clear this launch target'
      : available
        ? 'Select for your next launch. Inspect a clear angle to add an entry marker.'
        : 'Only exposed enemy systems can be marked'
    this.pick.querySelector('span')!.textContent = marked
      ? 'Clear mark'
      : available
        ? 'Mark target'
        : !live.alive
          ? 'Offline'
          : 'Armored'
  }
  private update() {
    const m = this.model,
      p = m.point
    const r = this.root,
      c = m.ship
    const live = this.livePoint
    this.paintLabel(live)
    const total = c.live(p.system)
    const i = c.points.filter((q) => q.system === p.system).indexOf(p) + 1
    for (const btn of r.querySelectorAll<HTMLButtonElement>('.r-systems button')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.id === p.system))
    }
    for (const btn of r.querySelectorAll<HTMLButtonElement>('.r-mount button')) btn.disabled = total <= 1
    r.querySelector('.r-mount span')!.textContent = p.name + '  ' + number(i) + ' / ' + number(total)
    const ambush = c.level === 1 && c.kind === 'dreadnought'
    const locked = ambush && p.system === 'core'
    const priority = locked
      ? 'Later sector'
      : !c.team
        ? 'Allied'
        : ambush
          ? p.system === 'shield'
            ? 'Generator'
            : 'Optional'
          : p.required
            ? 'Required'
            : p.system === 'core'
              ? 'Reactor'
              : 'Optional'
    r.querySelector('.r-notes')!.innerHTML =
      `<div class="micro"><b>${live.alive ? priority : 'Offline'}</b> &nbsp; / &nbsp; ${hullValue(Math.max(0, this.selectedHP))} HP ${live.seals && live.alive ? ' &nbsp; / &nbsp; ' + live.seals + (live.seals === 1 ? ' seal' : ' seals') : ''}</div><p>${tip(live)}</p>`
    r.querySelector('[data-action="inspect"] span')!.textContent =
      m.zoom > 1.05 ? 'Full ship' : 'Inspect mount'
    const pair =
      c.kind === 'corvette' || c.kind === 'atlas'
        ? this.fleet[1]
        : (this.fleet.find((z) => z.kind === 'corvette') ?? this.fleet[0])
    const sizes = [c, pair].sort((a, b) => hullLengths[b.kind] - hullLengths[a.kind])
    const max = hullLengths[sizes[0].kind]
    r.querySelector('.r-scale')!.innerHTML = sizes
      .map(
        (v) =>
          `<div class="${v === c ? 'selected' : ''}"><span>${v.name}</span><i><b style="width:${(100 * hullLengths[v.kind]) / max}%"></b></i>${scaleLabel(v)}</div>`,
      )
      .join('')
    this.wake()
  }
  draw() {
    const a = this.layer,
      m = this.model
    const b = a.getBoundingClientRect()
    if (!b.width || !b.height) return
    m.render(this.g.device.renderer, b)
    const d = a.getContext('2d')!,
      ratio = Math.min(2, devicePixelRatio),
      w = b.width,
      h = b.height
    if (a.width !== Math.round(w * ratio) || a.height !== Math.round(h * ratio)) {
      a.width = Math.round(w * ratio)
      a.height = Math.round(h * ratio)
    }
    d.setTransform(ratio, 0, 0, ratio, 0, 0)
    d.clearRect(0, 0, w, h)
    const size = clamp(h / 520, 0.73, 1.65)
    d.lineWidth = 1
    d.strokeStyle = '#89c6ff0e'
    const step = Math.max(28, w / 14)
    for (let k = (w * 0.5) % step; k < w; k += step) d.strokeRect(Math.floor(k) + 0.5, 0, 0, h)
    for (let k = (h * 0.5) % step; k < h; k += step) d.strokeRect(0, Math.floor(k) + 0.5, w, 0)
    const live = this.livePoint
    if (
      (live.alive ? Math.ceil(live.hp) : -1) !== this.selectedHP ||
      this.overlay !== (!!live.team && m.zoom > 1.05) ||
      (!!live.team && live.vulnerable && this.pick?.disabled)
    )
      this.update()
    if (this.overlay) {
      this.lane.probe(live, m.outward, this.g.kind, this.g.battle?.caps ?? this.fleet)
      approachDisplay(d, w, h, m, live, this.lane)
    }
    for (const pin of m.pins) {
      const isCurrent = pin.point === m.point
      const focus = pin.point.system === m.point.system
      const x = pin.x,
        y = pin.y
      const radius = isCurrent ? 16 * size : focus ? 8 * size : 4.3 * size
      const gone = !!this.g.battle && !live.cap.points.find((q) => q.id === pin.point.id)?.alive
      if (gone) {
        d.strokeStyle = '#bec8d8ac'
        d.lineWidth = 2.1
        d.beginPath()
        const gap = radius * 0.76
        d.moveTo(x - gap, y - gap)
        d.lineTo(x + gap, y + gap)
        d.moveTo(x - gap, y + gap)
        d.lineTo(x + gap, y - gap)
        d.stroke()
        continue
      }
      if (this.g.designation.marked(pin.point)) {
        const length = radius + 10 * size
        d.strokeStyle = '#71ffdc'
        d.lineWidth = 2.2
        d.beginPath()
        d.moveTo(x, y - length)
        d.lineTo(x - length, y)
        d.lineTo(x, y + length)
        d.lineTo(x + length, y)
        d.closePath()
        d.stroke()
      }
      d.strokeStyle = isCurrent ? '#fff7d7' : focus ? '#ffab4b' : '#c2ddff9e'
      d.fillStyle = focus ? '#ff85275c' : '#040f24a6'
      d.lineWidth = focus ? 1.8 : 1
      d.beginPath()
      d.arc(x, y, radius, 0, Math.PI * 2)
      d.fill()
      d.stroke()
      if (isCurrent) {
        d.fillStyle = '#fff'
        for (let q = 0; q < 4; q++) {
          const left = Math.sin(q * Math.PI * 0.5),
            up = Math.cos(q * Math.PI * 0.5)
          d.fillRect(x + left * radius - 1, y + up * radius - 1, left * 8 * size || 2, up * 8 * size || 2)
        }
      }
    }
    if (w < 528) return
    const meters = [10, 25, 50, 100, 200, 500, 1000, 2000].filter((n) => n * m.ppm <= w * 0.148).pop() ?? 5
    const length = meters * m.ppm,
      y = h - 26 * size
    d.strokeStyle = '#98b4d4'
    d.lineWidth = 1
    d.beginPath()
    d.moveTo(18, y - 3)
    d.lineTo(18, y + 3)
    d.lineTo(18 + length, y + 3)
    d.lineTo(18 + length, y - 3)
    d.stroke()
    d.fillStyle = '#adc8e2'
    d.font = Math.max(10, 11 * size) + 'px "IBM Plex Mono",monospace'
    d.fillText(meters >= 1000 ? meters / 1000 + ' KM' : meters + ' M', 18, y - 5)
  }
}
