import type { Game } from './game'
import { classes, clamp, type ShipClass, type Level } from '../game/data'
import {
  defaults,
  equip,
  tree,
  maxSaveSize,
  previewCampaign,
  type Progress,
  type Settings,
  type Talent,
} from '../game/profile'
import { logbook, confirmBackup } from '../ui/logbook'
import { outcome, selection } from '../ui/campaign'
import { title } from '../ui/title'
import type { Fitting } from '../art/service'
import { deployment, deploymentTick, reselect, inspectEquipment } from '../ui/deployment'
import { icon } from '../ui/icons'
import { flightReport, trace, selectDamageChart } from '../ui/flightReport'
import { briefing, drawBlueprint } from '../ui/briefing'
import { Recon } from '../ui/recon'
import { nextTalent, talents } from '../ui/talents'
import {
  abandon,
  controls,
  loading,
  pause,
  settings,
  settingsOptions,
  valueFor,
  type GuidePage,
  guides,
} from '../ui/options'
import { ships } from '../game/data'

export type Page =
  | 'home'
  | 'missions'
  | 'hangar'
  | 'briefing'
  | 'recon'
  | 'talents'
  | 'controls'
  | 'settings'
  | 'flight'
  | 'loading'
  | 'pause'
  | 'logbook'
  | 'restore'
  | 'restart'
  | 'leave'
  | 'outcome'
  | 'recorder'
type SelectKey = 'quality' | 'controls'

export class Deck {
  page: Page = 'home'
  private backTarget: Page = 'home'
  private menuParent: Page = 'home'
  private craftParent: Page = 'home'
  private intel = 1
  fitting: Fitting = 0
  private pin?: HTMLElement
  equipment(index: Fitting) {
    const g = this.g
    if (this.page !== 'hangar') return
    this.fitting = index
    this.pin = index ? (this.element.querySelector<HTMLElement>('.equipment-pin') ?? undefined) : undefined
    inspectEquipment(g.kind, index, !g.battle && g.profile.commissionsGunship(g.level), g.input.touch)
    g.refreshBackground()
  }
  pointAt(x: number, y: number) {
    if (!this.pin) return
    this.pin.style.transform =
      'translate3d(' + ((x + 1) * 50).toFixed(2) + 'vw,' + ((1 - y) * 50).toFixed(2) + 'vh,0)'
  }
  recon?: Recon
  private perk: Talent = 'cascade'
  private guide: GuidePage = 'keyboard'
  private pending?: { text: string; record: Progress }
  private logStatus = ''
  constructor(
    readonly element: HTMLElement,
    readonly g: Game,
  ) {
    element.addEventListener('click', (e) => {
      const item = (e.target as Element).closest<HTMLButtonElement>('button[data-action]')
      if (!item || item.disabled) return
      this.click(item)
    })
    element.addEventListener('pointerover', (e) => {
      const target = (e.target as Element).closest('button[data-action]')
      if (!target || target.matches(':disabled') || e.pointerType === 'touch') return
      if (e.relatedTarget instanceof Node && target.contains(e.relatedTarget)) return
      this.g.audio.ui()
    })
    element.addEventListener('input', (e) => {
      if (e.target instanceof HTMLInputElement) this.slider(e.target)
    })
    document.addEventListener('fullscreenchange', () => this.fullscreenIcon())
    window.addEventListener('resize', () => {
      if (this.page === 'recorder' && this.g.battle) trace(this.g.battle)
    })
  }
  open(page: Page) {
    this.pin = undefined
    this.fitting = 0
    if (page !== 'recon') this.recon = undefined
    this.page = page
    this.element.dataset.page = page
    this.element.classList.remove('pad-focus')
    this.draw()
    this.g.refreshBackground()
  }
  private draw() {
    const app = this.g,
      p = app.profile,
      b = app.battle
    let html = ''
    switch (this.page) {
      case 'home':
        html = title(
          !!p.progress.results[1] || (p.progress.unlocked > 1 && !p.dev),
          p.dev,
          p.settings.muted,
          p.progress.cleared,
        )
        break
      case 'missions':
        html = selection(p)
        break
      case 'logbook':
        html = logbook(p, this.logStatus)
        break
      case 'restore':
        html = confirmBackup(this.pending!.record, p.progress)
        break
      case 'hangar':
        html = deployment(p, app.level, app.kind, b, app.designation.label)
        break
      case 'briefing':
        html = briefing(p, app.level, app.kind, this.intel, b)
        break
      case 'recon':
        html = this.recon!.markup()
        break
      case 'talents':
        html = talents(p, this.perk, !!b)
        break
      case 'settings':
        html = settings(p)
        break
      case 'controls':
        html = controls(p, this.guide)
        break
      case 'pause':
        html = pause(b!, p)
        break
      case 'restart':
      case 'leave':
        html = abandon(this.page === 'restart')
        break
      case 'recorder':
        html = flightReport(p, b!)
        break
      case 'outcome':
        html = outcome(p, b!)
        break
      case 'loading':
        html = loading(app.level, ships[app.kind].name)
        break
    }
    const scroll = this.page === 'briefing' ? this.element.querySelector('.intel-scroll')?.scrollTop || 0 : 0
    this.element.innerHTML = html
    if (this.page === 'recon') this.recon!.bind(this.element)
    if (this.page === 'recorder') {
      const field = this.element.querySelector<HTMLInputElement>('#replay')!
      field.oninput = () => trace(b!)
      trace(b!)
    }
    if (this.page === 'briefing') {
      drawBlueprint(app.level, this.intel)
      this.element.querySelector('.intel-scroll')!.scrollTop = scroll
    }
    if (this.page === 'hangar' && b) deploymentTick(app.kind, b, app.designation)
  }
  updateShip() {
    this.pin = undefined
    this.fitting = 0
    const g = this.g
    if (this.page === 'briefing') this.draw()
    if (this.page === 'hangar')
      reselect(g.level, g.kind, g.battle, !g.battle && g.profile.commissionsGunship(g.level))
  }
  private back() {
    const g = this.g
    switch (this.page) {
      case 'home':
      case 'loading':
        return
      case 'pause':
        g.resume()
        return
      case 'logbook':
        this.open('missions')
        return
      case 'recorder':
        this.open('outcome')
        return
      case 'restore':
        this.pending = undefined
        this.open('logbook')
        return
      case 'controls':
        this.open(this.menuParent)
        return
      case 'settings':
        this.open(this.backTarget)
        return
      case 'recon':
        this.open('briefing')
        return
      case 'briefing':
      case 'talents':
        this.open('hangar')
        return
      case 'hangar':
        if (this.fitting) {
          this.equipment(0)
          return
        }
        if (g.battle) {
          g.pause()
          return
        }
        g.lobby(this.craftParent === 'missions' ? 'missions' : 'home')
        return
      case 'restart':
      case 'leave':
        this.open('pause')
        return
      default:
        g.lobby('home')
    }
  }
  mute() {
    const app = this.g
    app.settings.muted = !app.settings.muted
    app.audio.settingsChanged()
    app.persist()
    const button = this.element.querySelector('[data-action=mute]')
    if (button) {
      button.innerHTML = icon(app.settings.muted ? 'mute' : 'sound')
      button.setAttribute('aria-label', app.settings.muted ? 'Unmute sound' : 'Mute sound')
    }
    const toggle = this.element.querySelector<HTMLButtonElement>('[data-key=muted]')
    if (toggle) this.updateOption(toggle)
  }
  fullscreen() {
    const doc = document as Document & { webkitExitFullscreen?: () => void }
    const element = doc.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void }
    const failed = () => this.g.audio.ui('deny')
    if (doc.fullscreenElement) void doc.exitFullscreen().catch(failed)
    else if (element.requestFullscreen) void element.requestFullscreen().catch(failed)
    else if (element.webkitRequestFullscreen) element.webkitRequestFullscreen()
    else failed()
  }
  private fullscreenIcon() {
    const button = this.element.querySelector('[data-action=full]')
    if (button) button.innerHTML = icon(document.fullscreenElement ? 'shrink' : 'full')
  }
  private slider(target: HTMLInputElement) {
    const key = target.dataset.key as keyof Settings
    if (typeof this.g.settings[key] !== 'number') return
    Object.assign(this.g.settings, { [key]: target.valueAsNumber * 0.01 })
    target.closest('label')!.querySelector('output')!.textContent = valueFor(key, this.g.settings)
    this.g.audio.settingsChanged()
    this.g.persist()
  }
  private updateOption(item: HTMLButtonElement) {
    const key = item.dataset.key as keyof Settings
    const config = this.g.settings
    if (typeof config[key] === 'boolean') item.setAttribute('aria-checked', String(config[key]))
    item.querySelector('b')!.textContent = valueFor(key, config)
  }
  private option(item: HTMLButtonElement, delta = 1) {
    const g = this.g,
      s = g.settings
    const key = item.dataset.key as keyof Settings
    if (typeof s[key] === 'boolean') Object.assign(s, { [key]: !s[key] })
    else {
      const opts = settingsOptions[key as SelectKey]
      const i = opts.findIndex(([k]) => k === s[key])
      Object.assign(s, { [key]: opts[(i + delta + opts.length) % opts.length][0] })
    }
    this.updateOption(item)
    this.applySettings()
  }
  private applySettings() {
    const g = this.g
    g.persist()
    g.audio.settingsChanged()
    g.device.mode(g.device.gameplay)
    g.refreshBackground()
  }
  private developer() {
    if (this.g.battle || !['home', 'missions'].includes(this.page)) return
    this.g.profile.toggleDev()
    this.draw()
  }
  private showLog(message = '') {
    this.pending = undefined
    this.logStatus = message
    this.open('logbook')
  }
  private exportSave() {
    if (this.page !== 'logbook') return
    const data = this.g.profile.exportCampaign()
    if (!data) return
    const a = document.createElement('a')
    const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }))
    a.href = url
    a.download = 'Riftwing-campaign.json'
    a.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 5000)
    this.showLog('Save file prepared')
  }
  private importSave() {
    if (this.page !== 'logbook' || this.g.profile.dev) return
    const control = document.createElement('input')
    control.type = 'file'
    control.accept = '.json,application/json'
    const container = this.element.querySelector('.logbook')
    control.onchange = async () => {
      const file = control.files?.[0]
      if (!file) return
      const text = file.size > maxSaveSize ? '' : await file.text().catch(() => '')
      if (!container?.isConnected || this.g.profile.dev) return
      const record = previewCampaign(text)
      if (!record) {
        this.g.audio.ui('deny')
        this.showLog('Invalid save file. Campaign unchanged.')
        return
      }
      this.logStatus = ''
      this.pending = { text, record }
      this.open('restore')
    }
    control.click()
  }
  private train(id: Talent) {
    const g = this.g,
      b = g.battle
    const success = b ? b.train(id) : equip(g.profile.progress, id)
    if (!success) {
      g.audio.ui('deny')
      return
    }
    if (!b) g.persist()
    this.draw()
  }
  private chooseAction(action: string, id = '', el?: HTMLButtonElement) {
    const g = this.g
    if (!g.ready || (g.busy && action !== 'back')) return
    const p = g.profile
    switch (action) {
      case 'back':
        this.back()
        break
      case 'mute':
        this.mute()
        break
      case 'full':
        this.fullscreen()
        break
      case 'dev':
        this.developer()
        break
      case 'start':
        this.craftParent = 'home'
        void g.prep(p.progress.cleared ? 1 : p.progress.selected)
        break
      case 'mission':
        this.craftParent = 'missions'
        void g.prep(Number(id) as Level)
        break
      case 'home':
        g.lobby('home')
        break
      case 'missions':
        g.lobby('missions')
        break
      case 'logbook':
        this.showLog()
        break
      case 'export':
        this.exportSave()
        break
      case 'import':
        this.importSave()
        break
      case 'restore':
        if (this.pending && this.page === 'restore' && p.restoreCampaign(this.pending.text)) {
          this.showLog(p.persistent ? 'Campaign restored' : 'Restored for this session only')
        }
        break
      case 'talents':
        this.perk = nextTalent(p)
        this.open('talents')
        break
      case 'controls':
        this.menuParent = this.page
        this.guide = g.input.guide
        this.open('controls')
        break
      case 'guide':
        this.guide = id as GuidePage
        this.draw()
        break
      case 'settings':
        this.backTarget = this.page
        this.open('settings')
        break
      case 'option':
        this.option(el!)
        break
      case 'defaults':
        Object.assign(p.settings, defaults)
        this.applySettings()
        this.draw()
        break
      case 'chart':
        if (this.page === 'recorder') selectDamageChart(this.element, id!)
        break
      case 'recorder':
        if (g.battle && !g.battle.live) this.open('recorder')
        break
      case 'briefing':
        this.intel = g.battle && g.battle.enemy === g.battle.caps[2] ? 2 : 1
        this.open('briefing')
        break
      case 'recon':
      case 'reconShip': {
        const index = action === 'reconShip' ? Number(id) : this.intel
        if (index > 0) this.intel = index
        this.recon = new Recon(g, index)
        this.open('recon')
        break
      }
      case 'clearTarget':
        g.designation.clear()
        this.draw()
        break
      case 'designate':
      case 'mount':
      case 'orient':
      case 'magnify':
      case 'inspect':
      case 'indexPoint':
        this.recon?.act(action, id)
        break
      case 'intel':
        this.intel = Number(id)
        this.draw()
        break
      case 'equipment':
        this.equipment(Number(id) === this.fitting ? 0 : (Number(id) as Fitting))
        break
      case 'craft':
        if (this.fitting && id === g.kind) this.equipment(0)
        void g.choose(id as ShipClass)
        break
      case 'launch':
        void g.launch()
        break
      case 'resume':
        g.resume()
        break
      case 'perk':
        this.perk = id as Talent
        this.draw()
        break
      case 'buy':
        this.train(this.perk)
        break
      case 'reset':
        if (!g.battle) {
          p.progress.talents = []
          delete p.progress.equipped
          g.persist()
          this.draw()
        }
        break
      case 'next':
        this.craftParent = 'missions'
        void g.prep(Math.min(4, g.level + 1) as Level)
        break
      case 'restart':
      case 'leave':
        this.open(action)
        break
      case 'retry':
        this.craftParent = 'missions'
        void g.prep(g.level, g.kind)
        break
    }
  }
  private click(item: HTMLButtonElement) {
    const data = item.dataset
    this.g.audio.ui('accept')
    this.chooseAction(data.action!, data.id ?? data.level, item)
  }

  private rotateCraft(delta: number) {
    let at = classes.indexOf(this.g.kind)
    for (let j = 0; j < 4; j++) {
      at = (at + delta + 4) % 4
      if (this.element.querySelector('[data-id="' + classes[at] + '"]:not(:disabled)')) {
        void this.g.choose(classes[at])
        break
      }
    }
  }
  private menuFocus(dir: number, selector: string) {
    const list = [...this.element.querySelectorAll<HTMLElement>(selector)]
    let i = list.findIndex((item) => item === document.activeElement)
    if (!list.length) return
    if (i < 0) i = dir > 0 ? -1 : 0
    this.element.classList.toggle('pad-focus', this.g.input.guide === 'controller')
    list[(i + dir + list.length) % list.length].focus()
  }
  private rotatePerk(dx: number, dy: number) {
    const x = tree.findIndex((b) => b.path.some((t) => t.id === this.perk))
    const y = tree[x].path.findIndex((t) => t.id === this.perk)
    this.perk = tree[(x + dx + 3) % 3].path[(y + dy + 4) % 4].id
    this.draw()
  }
  private pick() {
    const item = document.activeElement as HTMLButtonElement
    if (
      item?.matches('button') &&
      (item.matches(':focus-visible') || this.g.input.guide === 'controller') &&
      this.element.contains(item) &&
      !['craft', 'perk', 'guide'].includes(item.dataset.action ?? '')
    ) {
      if (!item.disabled) this.click(item)
      return
    }
    switch (this.page) {
      case 'home':
        this.chooseAction('start')
        break
      case 'missions':
        this.chooseAction('mission', String(this.g.profile.progress.selected))
        break
      case 'briefing':
        this.back()
        break
      case 'hangar':
        this.chooseAction('launch')
        break
      case 'outcome':
        this.chooseAction(!this.g.battle?.won ? 'retry' : this.g.level === 4 ? 'missions' : 'next')
        break
      case 'talents':
        this.train(this.perk)
        break
      case 'recorder':
      case 'controls':
      case 'settings':
      case 'restart':
      case 'leave':
      case 'restore':
      case 'logbook':
        this.back()
        break
      case 'pause':
        this.g.resume()
        break
    }
  }
  key(code: string, e?: KeyboardEvent) {
    const g = this.g
    if (!g.ready || this.page === 'loading') return
    if (code === 'KeyM' || code === 'F8' || code === 'F11') {
      e?.preventDefault()
      g.action(code)
      return
    }
    if (code === 'F9') {
      e?.preventDefault()
      this.developer()
      return
    }
    if (code === 'Escape' || code === 'Backspace' || (code === 'KeyP' && this.page === 'pause')) {
      e?.preventDefault()
      this.back()
      return
    }
    if (this.page === 'missions' && (code === 'KeyL' || code === 'KeyY')) {
      this.showLog()
      return
    }
    if ((code === 'KeyV' || code === 'KeyY') && this.page === 'briefing') {
      this.chooseAction('recon')
      return
    }
    if (this.recon) {
      const m = this.recon
      e?.preventDefault()
      const dir = code === 'ArrowLeft' || code === 'ArrowUp' || code === 'KeyQ' ? -1 : 1
      if (code === 'KeyF' || (code === 'KeyI' && g.input.guide === 'controller'))
        this.chooseAction('designate')
      else if (code === 'KeyI' || code === 'KeyV' || code === 'KeyY') this.back()
      else if (code === 'ArrowLeft' || code === 'ArrowRight')
        this.chooseAction('reconShip', String((m.index + dir + m.total) % m.total))
      else if (code === 'ArrowUp' || code === 'ArrowDown') m.select(dir)
      else if (code === 'KeyQ' || code === 'KeyE') m.act('indexPoint', String(dir))
      else if (code === 'Enter' || code === 'NumpadEnter' || code === 'Space') m.act('inspect')
      else if (code === 'KeyR' || code === 'Home') m.act('orient')
      else if (code === 'Equal' || code === 'Minus') m.act('magnify', code === 'Equal' ? '1' : '-1')
      else if (['KeyA', 'KeyD', 'KeyW', 'KeyS'].includes(code)) {
        m.model.orbit(
          code === 'KeyA' ? -0.22 : code === 'KeyD' ? 0.22 : 0,
          code === 'KeyW' ? 0.16 : code === 'KeyS' ? -0.16 : 0,
        )
        g.refreshBackground()
      }
      return
    }
    if (code === 'KeyI' && (this.page === 'outcome' || this.page === 'recorder')) {
      this.chooseAction(this.page === 'recorder' ? 'back' : 'recorder')
      return
    }
    if (this.page === 'recorder' && (code === 'KeyQ' || code === 'KeyE')) {
      this.chooseAction('chart', code === 'KeyQ' ? 'fleet' : 'weapons')
      return
    }
    if (code === 'KeyI' && (this.page === 'hangar' || this.page === 'briefing')) {
      this.chooseAction(this.page === 'briefing' ? 'back' : 'briefing')
      return
    }
    if (this.page === 'hangar' && (code === 'KeyQ' || code === 'KeyE')) {
      this.equipment(((this.fitting + (code === 'KeyQ' ? 3 : 1)) % 4) as Fitting)
      g.audio.ui()
      return
    }
    if (code === 'KeyY' && this.page === 'hangar') {
      this.chooseAction('talents')
      return
    }
    if (code === 'KeyY' && this.page === 'talents' && !g.battle) {
      this.chooseAction('reset')
      return
    }
    if (code === 'Enter' || code === 'NumpadEnter' || code === 'Space') {
      e?.preventDefault()
      g.audio.ui('accept')
      this.pick()
      return
    }
    const key = Number(code.slice(-1))
    if (code.startsWith('Digit') && key >= 1 && key <= 4) {
      if (this.page === 'hangar' || this.page === 'briefing') void g.choose(classes[key - 1])
      if (this.page === 'missions' && key <= g.profile.progress.unlocked)
        this.chooseAction('mission', String(key))
      return
    }
    if (!code.startsWith('Arrow')) return
    const dx = code === 'ArrowRight' ? 1 : code === 'ArrowLeft' ? -1 : 0
    const dy = code === 'ArrowDown' ? 1 : code === 'ArrowUp' ? -1 : 0
    const dir = dx || dy
    const focused = document.activeElement
    if (this.page === 'settings' && dx && focused instanceof HTMLInputElement && e) return
    e?.preventDefault()
    g.audio.ui('click')
    switch (this.page) {
      case 'home':
      case 'pause':
        this.menuFocus(dir, '.main-link')
        break
      case 'missions':
        this.menuFocus(dir, dx ? '.plate:not(:disabled)' : '.plate:not(:disabled),.log-link')
        break
      case 'recorder': {
        if (dy) this.element.querySelector('.record-scroll')?.scrollBy({ top: dy * 70 })
        if (dx) {
          const field = this.element.querySelector<HTMLInputElement>('#replay')!
          field.valueAsNumber += dx * (e?.shiftKey ? 1 : Math.max(1, Math.floor(Number(field.max) / 72)))
          trace(g.battle!)
        }
        break
      }
      case 'briefing':
        if (dx && g.level !== 3) this.chooseAction('intel', this.intel === 1 ? '2' : '1')
        else this.rotateCraft(dir)
        break
      case 'hangar':
        this.rotateCraft(dir)
        break
      case 'talents':
        this.rotatePerk(dx, dy)
        break
      case 'settings':
        if (dx && focused instanceof HTMLButtonElement && focused.dataset.action === 'option')
          this.option(focused, dir)
        else if (dx && focused instanceof HTMLInputElement) {
          focused.value = String(clamp(focused.valueAsNumber + dir * 5, +focused.min, +focused.max))
          this.slider(focused)
        } else this.menuFocus(dir, '.option button, button.option, input, .actions button')
        break
      case 'controls':
        if (dx) {
          this.guide = guides[(guides.indexOf(this.guide) + guides.length + dx) % guides.length]
          this.draw()
        } else this.element.querySelector('.guides')!.scrollBy({ top: dy * 64 })
        break
      default:
        this.menuFocus(dir, '.action:not(:disabled)')
    }
  }
}
