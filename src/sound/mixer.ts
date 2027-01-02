import { asset } from '../assets'
import { Vector3 } from 'three'
import { clamp } from '../game/data'
import type { SoundCue } from '../game/actors'
import type { Hardpoint } from '../game/capital'
import type { Battle } from '../game/battle'
import type { Settings } from '../game/profile'
import { radio, channel, type Callout } from './radio'
import { nacelle, tones } from './synthesis'
import { AudioTransport } from './transport'

type Library = 'comms' | 'assault' | 'armory' | 'detonations' | 'control' | 'wing' | 'impact'
type Track = 'overture' | 'sortie' | 'siege' | 'return'
type Soundbank = ReturnType<typeof tones>
type Voice = keyof Soundbank
type Playback = { source: AudioBufferSourceNode; gain: GainNode }
const path = (name: string) => asset('audio/' + name + '.mp3')
const center = new Vector3()

const urgent = new Set<Callout>([
  'lance',
  'silenced',
  'jump',
  'corvette',
  'victory',
  'clear',
  'lost',
  'oneLeft',
  'trench',
  'exposed',
  'core',
  'breach',
  'pinned',
  'talon',
  'elites',
  'pierce',
  'lastWing',
  'atlasBay',
  'permanent',
  'withdraw',
  'seals',
])
const interrupt = new Set<Callout>([
  'silenced',
  'withdraw',
  'lastWing',
  'jump',
  'corvette',
  'victory',
  'clear',
  'lost',
  'oneLeft',
  'trench',
  'exposed',
  'core',
])
const idle = new Set<Callout>([
  'reduced',
  'coasting',
  'heading',
  'behind',
  'tracking',
  'inside',
  'copilot',
  'restored',
  'airControl',
  'rival',
  'ace',
  'bombers',
  'cleared',
  'another',
  'volley',
  'salvo',
  'opened',
  'surge',
])
const UI = new Set<SoundCue>([
  'acquired',
  'lock',
  'alert',
  'warning',
  'hurt',
  'shield',
  'hit',
  'fleet',
  'repair',
  'detonate',
  'warp',
  'deployed',
  'crash',
  'scrape',
  'brace',
])

/** Score, effects, radio and engines have separate gains. There are no
 * autoplay requests until a real gesture creates and unlocks this graph. */
export class Mixer {
  private ctx?: AudioContext
  private readonly transport = new AudioTransport()
  private master!: GainNode
  private music!: GainNode
  private effects!: GainNode
  private voice!: GainNode
  private engine?: ReturnType<typeof nacelle>
  private bank?: Soundbank
  private clips: Partial<Record<Library, AudioBuffer>> = {}
  private track: Track = 'overture'
  private variation = 0
  private playing?: Playback
  private readonly charges = new Map<Hardpoint, Playback>()
  private radio?: Playback
  private current = ''
  private version = 0
  private status: 'idle' | 'ready' | 'unavailable' = 'idle'
  private last: Record<string, number> = Object.create(null)
  private loading?: Promise<void>
  private hidden = false
  private paused = false
  private currentlySpeaking = false
  private active = 0
  private playCount = 0
  private lastLine?: Callout
  private corePending?: 'exposed' | 'core'
  private intercom = 0
  private elapsed = 0
  get batteryCall() {
    return this.lastLine === 'beam' && this.seconds > 0
  }
  get speaker() {
    return this.lastLine && channel(this.lastLine) !== 'control'
      ? 'ROOK   /   WING LEAD'
      : 'ATLAS   /   FLIGHT CONTROL'
  }
  caption = ''
  seconds = 0
  constructor(readonly settings: Settings) {}
  get info() {
    return {
      status: this.status,
      state: this.ctx?.state || 'idle',
      music: this.current,
      clips: Object.keys(this.clips),
      playing: this.active,
      total: this.playCount,
      line: this.seconds > 0 ? this.lastLine : null,
      muted: this.settings.muted,
    }
  }
  get ready() {
    return this.loading
  }
  unlock() {
    if (this.status === 'unavailable') return
    if (this.ctx) {
      if (!this.hidden && !this.paused && this.ctx.state !== 'running')
        this.transport.sync(this.ctx, false, navigator.userActivation?.isActive ?? true)
      return
    }
    try {
      const ctx = (this.ctx = new AudioContext({ latencyHint: 'interactive' }))
      const limiter = new DynamicsCompressorNode(ctx, {
        threshold: -12,
        ratio: 6,
        knee: 13,
        attack: 0.005,
        release: 0.165,
      })
      this.master = new GainNode(ctx, { gain: 0 })
      this.voice = new GainNode(ctx)
      this.music = new GainNode(ctx)
      this.effects = new GainNode(ctx)
      this.master.connect(limiter).connect(ctx.destination)
      this.voice.connect(this.master)
      this.music.connect(this.master)
      this.effects.connect(this.master)
      this.engine = nacelle(ctx, this.effects)
      this.bank = tones(ctx)
      this.settingsChanged()
      this.transport.sync(ctx, this.hidden || this.paused, navigator.userActivation?.isActive ?? true)
      this.loading = this.loadSamples()
      void this.startScore()
    } catch {
      this.status = 'unavailable'
    }
  }
  private async loadSamples() {
    const names: Library[] = ['armory', 'detonations', 'control', 'wing', 'impact', 'comms', 'assault']
    try {
      await Promise.all(
        names.map(async (key) => {
          this.clips[key] = await this.decode(key)
          if (this.seconds > 0.5 && this.lastLine && key === channel(this.lastLine) && !this.radio)
            this.transmit(this.lastLine)
        }),
      )
      this.status = 'ready'
    } catch {
      // Synthesized effects and text remain functional without decoded media.
      this.status = 'unavailable'
    }
  }
  private async decode(key: string) {
    const res = await fetch(path(key))
    if (!res.ok) throw Error('Missing audio asset ' + key)
    return this.ctx!.decodeAudioData(await res.arrayBuffer())
  }
  settingsChanged() {
    if (!this.ctx || !this.master) return
    const s = this.settings
    const t = this.ctx.currentTime
    const on = !s.muted
    this.master.gain.setTargetAtTime(on ? s.volume : 0, t, 0.019)
    this.voice.gain.setTargetAtTime(s.radio * 1.19, t, 0.038)
    this.duck(!!(this.seconds > 0 && s.radio > 0))
  }
  private duck(speaking: boolean) {
    if (!this.ctx || !this.music) return
    const time = this.ctx.currentTime
    this.currentlySpeaking = speaking
    const tau = speaking ? 0.04 : 0.23
    this.music.gain.setTargetAtTime(this.settings.music * (speaking ? 0.41 : 0.95), time, tau)
    this.effects.gain.setTargetAtTime(speaking ? 0.55 : 0.86, time, tau)
  }
  hold(paused: boolean, hidden = document.hidden) {
    this.paused = paused
    this.hidden = hidden
    if (!this.ctx) return
    this.transport.sync(this.ctx, paused || hidden, false)
  }
  score(key: Track, variation = 0) {
    if (key === this.track && variation === this.variation) return
    this.track = key
    this.variation = variation
    if (this.ctx) void this.startScore()
  }
  private fade(v?: Playback, duration = 0.75) {
    if (!v || !this.ctx) return
    const now = this.ctx.currentTime
    const g = v.gain.gain
    g.cancelScheduledValues(now)
    g.setValueAtTime(g.value, now)
    g.linearRampToValueAtTime(0, now + duration)
    v.source.stop(now + duration + 0.012)
  }
  private async startScore() {
    const ctx = this.ctx!
    const key = this.track
    const serial = ++this.version
    this.fade(this.playing)
    this.playing = undefined
    try {
      const buffer = await this.decode(key)
      if (serial !== this.version) return
      const returning = key === 'return'
      const source = new AudioBufferSourceNode(ctx, { buffer, loop: !returning })
      if (!returning) {
        // Blend a short tail into the head of each locally decoded score.
        // Reenter after the overlap for a continuous sample boundary.
        const overlap = Math.floor(buffer.sampleRate * 0.73)
        const skip = Math.floor(buffer.sampleRate * 0.13)
        for (let c = 0; c < buffer.numberOfChannels; c++) {
          const raw = buffer.getChannelData(c)
          for (let i = 0; i < overlap; i++) {
            const j = raw.length - skip - overlap + i
            const k = i / overlap
            raw[j] = raw[j] * (1 - k) + raw[i] * k
          }
        }
        source.loopStart = overlap / buffer.sampleRate
        source.loopEnd = buffer.duration - skip / buffer.sampleRate
      }
      const gain = new GainNode(ctx, { gain: 0 })
      source.connect(gain).connect(this.music)
      const volume = key === 'sortie' ? 1.7 : key === 'siege' ? 1.35 : key === 'overture' ? 0.81 : 0.93
      const now = ctx.currentTime
      gain.gain.setValueAtTime(0, now)
      gain.gain.linearRampToValueAtTime(volume, now + (returning ? 0.04 : 0.82))
      this.current = key
      this.playing = { source, gain }
      source.start(now, this.variation)
      source.onended = () => {
        gain.disconnect()
        if (returning && serial === this.version) this.score('overture')
      }
    } catch {
      if (serial === this.version) this.current = ''
    }
  }
  call(key: Callout) {
    if (this.intercom > 0 && idle.has(key)) return false
    if (this.seconds > 0) {
      if (!urgent.has(key)) return false
      if (this.lastLine && urgent.has(this.lastLine) && !interrupt.has(key)) return false
      // The last drive can open the core on the very same hit. Preserve
      // the engine report and the tail of a mission briefing, then check
      // that the reactor still exists before issuing an attack order.
      if ((key === 'core' || key === 'exposed') && (this.lastLine === 'pinned' || this.seconds <= 1.1)) {
        this.corePending = key
        return
      }
    }
    this.clearRadio()
    this.lastLine = key
    const [, length, text] = radio[key]
    this.caption = text
    this.seconds = length
    this.intercom = length + 3.5
    this.elapsed = 0
    if (this.ctx && this.clips[channel(key)]) this.transmit(key)
    return true
  }
  private transmit(key: Callout) {
    const spoken = this.clips[channel(key)]!
    const [start, length] = radio[key]
    if (this.elapsed < 0.15) this.tone('open', 0.86)
    this.radio = this.play(spoken, 0.96, 0, 1, start + this.elapsed, length - this.elapsed, this.voice)
    this.duck(this.settings.radio > 0)
  }
  clearRadio() {
    this.corePending = undefined
    this.fade(this.radio, 0.051)
    this.radio = undefined
    this.seconds = this.intercom = 0
    this.caption = ''
    if (this.currentlySpeaking) this.duck(false)
  }
  tick(b: Battle | undefined, dt: number) {
    if (this.paused || this.hidden) return
    if (this.charges.size) {
      for (const [gun, sound] of this.charges) {
        if (!b?.live || gun.charge === 0 || !gun.alive || gun.hacked > 0 || !b.caps.includes(gun.cap)) {
          this.fade(sound, 0.06)
          this.charges.delete(gun)
        }
      }
    }
    this.intercom -= dt
    if (
      this.seconds > 0 &&
      b &&
      ((this.lastLine === 'beam' && !b.fleet.warning) ||
        (this.lastLine === 'lance' && !b.encounter.charging) ||
        (this.lastLine === 'behind' && !b.flight.aceBehind()) ||
        (this.lastLine === 'heading' && !b.gunner.active) ||
        (this.lastLine === 'sister' && !b.roster.hasBay(1)) ||
        (this.lastLine === 'copilot' && !b.gunner.active) ||
        (this.lastLine === 'inside' && !b.flight.field) ||
        (this.lastLine === 'tracking' && !b.controlsEnabled))
    )
      this.clearRadio()
    if (this.seconds > 0) {
      this.elapsed += dt
      this.seconds -= dt
      if (this.seconds <= 0) {
        this.caption = ''
        if (this.currentlySpeaking) this.duck(false)
        if (this.corePending) {
          const next = this.corePending
          this.corePending = undefined
          if (b?.phase === 'combat' && b.caps.some((c) => c.team && c.active && c.coreOpen)) this.call(next)
        }
      }
    }
    const p = b?.player
    if (!p || !b?.controlsEnabled) this.engine?.(-1, 1, false)
    else
      this.engine?.(
        p.v.length() / p.spec.speed,
        p.kind === 'gunship' ? 1.42 : p.kind === 'bomber' ? 1.23 : p.kind === 'strike' ? 1 : 0.86,
        p.boosting,
      )
  }
  private play(
    buffer: AudioBuffer,
    level: number,
    pan = 0,
    rate = 1,
    start = 0,
    duration = buffer.duration,
    bus = this.effects,
  ) {
    const c = this.ctx!
    const source = new AudioBufferSourceNode(c, { buffer, playbackRate: rate })
    const gain = new GainNode(c, { gain: 0 })
    const t = c.currentTime
    const end = t + duration / rate
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(level, t + 0.002)
    gain.gain.setValueAtTime(level, end - Math.min(0.043, (0.23 * duration) / rate))
    gain.gain.linearRampToValueAtTime(0, end)
    if (Math.abs(pan) > 0.04)
      source.connect(new StereoPannerNode(c, { pan: clamp(pan, -1, 1) })).connect(gain)
    else source.connect(gain)
    gain.connect(bus)
    this.active++
    this.playCount++
    source.onended = () => {
      source.disconnect()
      gain.disconnect()
      this.active--
    }
    source.start(t, start, duration)
    return { source, gain }
  }
  private tone(voice: Voice, level = 1, pan = 0, rate = 1) {
    if (!this.bank || this.settings.muted) return
    this.play(this.bank[voice], level, pan, rate)
  }
  ui(key: 'click' | 'accept' | 'deny' = 'click') {
    if (!this.ctx || !this.permit('ui', 0.04)) return
    this.tone(key, 0.69)
  }
  private permit(key: string, dt: number) {
    const now = this.ctx!.currentTime
    if (now - (this.last[key] ?? -10) < dt) return false
    this.last[key] = now
    return true
  }

  /** Critical cockpit feedback has a separate budget from distant combat.
   * Distance falloff and pan use the pilot's local axes. */
  cue(key: SoundCue, b?: Battle, at?: Vector3) {
    if (!this.ctx || !this.bank || this.settings.muted || this.paused || this.hidden) return
    const important = UI.has(key)
    if (this.active > (important ? 66 : at ? 29 : 44)) return
    let pan = 0
    let volume = 1
    if (at && b) {
      const p = b.player
      center.subVectors(at, p.p)
      const distance = center.length()
      const range =
        key === 'collapse' ||
        key === 'charging' ||
        key === 'detonate' ||
        key === 'beam' ||
        key === 'rupture' ||
        key === 'seal'
          ? 1790
          : key === 'explosion'
            ? 516
            : 225
      if (distance > range * 3.46) return
      pan = (0.85 * center.dot(b.flight.sightRight)) / Math.max(1, distance)
      volume = clamp((1 - distance / (range * 3.46)) / (1 + (distance / range) * 0.73), 0, 1)
    }
    const gap =
      key === 'membrane'
        ? 1.17
        : key === 'charging'
          ? 1.44
          : key === 'station'
            ? 0.43
            : key === 'collapse'
              ? 0.8
              : key === 'hit'
                ? 0.047
                : key === 'shield' || key === 'hurt'
                  ? 0.097
                  : key === 'warning'
                    ? 0.072
                    : key === 'acquired'
                      ? 0.29
                      : key === 'lock'
                        ? 0.123
                        : key === 'plink'
                          ? 0.164
                          : at
                            ? 0.066
                            : 0.026
    if (!this.permit(at ? 'world' + key : key, gap)) return
    const shift = 0.967 + Math.random() * 0.067
    const sample = (
      name: 'armory' | 'detonations' | 'impact' | 'assault',
      offset: number,
      length: number,
      gain: number,
      speed: number,
    ) => {
      const clip = this.clips[name]
      if (clip) this.play(clip, gain * volume, pan, speed * shift, offset, length)
    }
    const tone = (id: Voice, level = 1, speed = 1) => this.tone(id, level * volume, pan, speed)
    switch (key) {
      case 'crash':
        sample('impact', 0, 1.67, 1.08, 0.91)
        tone('echo', 0.74, 0.46)
        break
      case 'scrape':
        sample('impact', 2.953, 1.54, 0.52, 1.13)
        break
      case 'brace':
        sample('impact', 5.609, 1.82, 0.83, 0.87)
        break
      case 'seal':
        sample('impact', 8.425, 1.54, 0.85, 0.94)
        break
      case 'salvo':
        sample('impact', 11.18, 2.76, 0.89, 1.05)
        break
      case 'interceptor':
        sample('armory', 0, 0.264, at ? 0.089 : 0.21, 1.42)
        tone('echo', at ? 0.18 : 0.62, 1.39 * shift)
        break
      case 'strike':
        sample('armory', 0, 0.374, at ? 0.13 : 0.24, 0.94)
        tone('cannon', at ? 0.18 : 0.465, 1.63 * shift)
        break
      case 'bomber':
        sample('armory', 1.994, 0.636, at ? 0.16 : 0.3, 0.92)
        tone('cannon', at ? 0.18 : 0.63, 0.83 * shift)
        break
      case 'gunship':
        sample('armory', 1.992, 0.626, at ? 0.13 : 0.285, 1.25)
        tone('lance', at ? 0.17 : 0.55, 0.86 * shift)
        break
      case 'turret':
        tone('echo', 0.42, 1.1 * shift)
        break
      case 'ion':
        tone('lance', 0.82, 1.69)
        sample('armory', 1.991, 0.63, 0.31, 1.22)
        break
      case 'missile':
        tone('harpoon', at ? 0.32 : 0.93, shift)
        sample('detonations', 0, 0.49, at ? 0.14 : 0.33, 1.31)
        break
      case 'explosion':
        sample('detonations', 0, 0.53, 0.73, shift * 0.89)
        tone('rupture', 0.39, 1.32 * shift)
        break
      case 'detonate':
        sample('detonations', 11.08, 4.72, 0.95, 0.957)
        tone('rupture', 0.91, 0.74)
        break
      case 'rupture':
        sample('detonations', 2.977, 1.94, 0.89, 0.92)
        tone('rupture', 0.9, shift)
        break
      case 'warp':
        sample('detonations', 6.83, 3.64, 1, 0.88)
        break
      case 'station':
        sample('assault', 0, 1.72, 0.49, 1.36)
        break
      case 'drop':
        sample('assault', 2.37, 1.86, 0.68, 1.05)
        tone('echo', 0.3, 0.72)
        break
      case 'membrane':
        sample('assault', 4.86, 2.85, 0.54, 1.27)
        break
      case 'collapse':
        sample('assault', 15.9, 2.7, 1.06, 0.96)
        break
      case 'charging':
        if (at && b && this.clips.assault) {
          for (const cap of b.caps)
            for (const part of cap.points) {
              if (part.p === at && part.charge > 0 && part.timer > 0.5) {
                const buildup = this.play(
                  this.clips.assault,
                  0.54 * volume,
                  pan,
                  2.82 / part.timer,
                  8.5,
                  2.82,
                )
                this.charges.set(part, buildup)
              }
            }
        }
        break
      case 'beam':
        sample('assault', 11.71, 3.75, 1.08, 0.97)
        tone('beam', 1)
        sample('armory', 2, 0.614, 0.33, 0.54)
        break
      case 'hit':
        tone('hit', 0.91, shift)
        break
      case 'plink':
        sample('armory', 7.995, 0.611, 0.32, 1.33)
        break
      case 'hurt':
        sample('armory', 7.987, 0.649, 0.63, 0.78)
        tone('damage', 0.95, shift)
        break
      case 'shield':
        sample('armory', 7.99, 0.54, 0.39, 1.17)
        tone('shield', 0.92, shift)
        break
      case 'slide':
        tone('drift', 1.03, 0.95)
        break
      case 'evade':
        sample('armory', 7.97, 0.661, 0.5, 1.34)
        tone('evade')
        break
      case 'deployed':
        sample('armory', 9.994, 3.74, 0.62, 1.04)
        break
      case 'boost':
        sample('armory', 10.61, 1.98, 0.55, 1.26)
        tone('damage', 0.5, 0.7)
        break
      case 'lock':
        tone('lock', 0.74)
        break
      case 'acquired':
        tone('locked', 0.95)
        break
      case 'alert':
        tone('threat', 0.69, 0.92 + (b?.flight.warning || 0) * 0.34)
        break
      case 'warning':
        tone('warning', 0.94, 1.13 - clamp(b?.flight.eta || 0, 0, 2) * 0.16)
        break
      case 'fleet':
        tone('fleet')
        break
      case 'repair':
        tone('repair')
        break
      case 'ace':
        tone('accept', 1, 0.88)
        break
    }
  }
}
