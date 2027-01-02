import { WebGLRenderer } from 'three'
import type { Quality, Settings } from '../game/profile'
import { clamp, SLOTS } from '../game/data'

const CAP = 7200
const fallbackAdapter = /swiftshader|llvmpipe|software raster|lavapipe/i

function adapter(gl: WebGL2RenderingContext | WebGLRenderingContext) {
  // Gecko already exposes the renderer through the standard query. Only
  // engines returning a generic label need the optional debug extension.
  const label = String(gl.getParameter(gl.RENDERER) ?? '')
  if (label && !/^(?:WebKit WebGL|WebGL|Mozilla)$/i.test(label)) return label
  const extension = gl.getExtension('WEBGL_debug_renderer_info')
  return extension ? String(gl.getParameter(extension.UNMASKED_RENDERER_WEBGL)) : label
}

// Multisampling is immutable once a canvas has a WebGL context. Probe a
// 1x1 context first so CPU rasterizers can skip the 4x multisample resolve.
function useMSAA() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1
  const gl = canvas.getContext('webgl2', { powerPreference: 'high-performance', antialias: false })
  if (!gl) return true
  // This one-pixel probe owns no resources and is discarded at startup.
  // Forcing context loss here reports a spurious graphics failure on Gecko.
  return !fallbackAdapter.test(adapter(gl))
}
export function distribution(samples: Float32Array, n: number) {
  const values = samples.slice(0, Math.min(n, samples.length)).sort()
  if (values.length === 0) return { mean: 0, median: 0, p95: 0, p99: 0, max: 0 }
  const pct = (p: number) => values[Math.min(values.length - 1, Math.floor(values.length * p))]
  return {
    mean: values.reduce((a, t) => a + t, 0) / values.length,
    median: pct(0.5),
    p95: pct(0.95),
    p99: pct(0.99),
    max: pct(1),
  }
}

/** CPU submit time and the actual rAF interval are deliberately separate.
 * A fast submit is never reported as a fast delivered frame. */
export class FrameLog {
  private delay = new Float32Array(CAP)
  private work = new Float32Array(CAP)
  private sim = new Float32Array(CAP)
  private draw = new Float32Array(CAP)
  private geometry = new Float32Array(CAP)
  private peakCalls = 0
  private peakTris = 0
  private peakPilots = 0
  private peakRounds = 0
  private totalUnits = 0
  private totalRounds = 0
  private fullFleetFrames = 0
  private over25 = 0
  private over50 = 0
  private total = 0
  frames = 0
  reset() {
    this.frames = this.peakCalls = this.peakTris = this.peakPilots = this.peakRounds = 0
    this.over25 = this.over50 = this.total = 0
    this.totalUnits = this.totalRounds = this.fullFleetFrames = 0
  }
  append(
    ms: number,
    job: number,
    physics: number,
    calls: number,
    triangles: number,
    units: number,
    shots: number,
  ) {
    const i = this.frames % CAP
    this.delay[i] = ms
    this.work[i] = job
    this.sim[i] = physics
    this.draw[i] = calls
    this.geometry[i] = triangles
    this.frames++
    this.peakCalls = Math.max(calls, this.peakCalls)
    this.peakTris = Math.max(triangles, this.peakTris)
    this.peakPilots = Math.max(units, this.peakPilots)
    this.peakRounds = Math.max(shots, this.peakRounds)
    this.totalUnits += units
    this.totalRounds += shots
    if (units === 2 * SLOTS) this.fullFleetFrames++
    if (ms > 25) this.over25++
    if (ms > 50) this.over50++
    this.total += ms
  }
  report() {
    return {
      frames: this.frames,
      milliseconds: this.total,
      fps: this.total ? (this.frames * 1000) / this.total : 0,
      intervalMs: distribution(this.delay, this.frames),
      cpuMs: distribution(this.work, this.frames),
      physicsMs: distribution(this.sim, this.frames),
      calls: distribution(this.draw, this.frames),
      triangles: distribution(this.geometry, this.frames),
      load: {
        meanSlots: this.frames ? this.totalUnits / this.frames : 0,
        meanProjectiles: this.frames ? this.totalRounds / this.frames : 0,
        fullFleetFrames: this.fullFleetFrames,
      },
      peak: {
        calls: this.peakCalls,
        triangles: this.peakTris,
        slots: this.peakPilots,
        projectiles: this.peakRounds,
      },
      over25ms: this.over25,
      over50ms: this.over50,
    }
  }
}

export class Screen {
  readonly renderer: WebGLRenderer
  readonly gpu: string
  readonly software: boolean
  readonly meter = document.createElement('aside')
  readonly log = new FrameLog()
  ratio = 1
  width = 0
  height = 0
  gameplay = false
  private cinematic = false
  lite = false
  private factor = 1
  private desired = 0
  private device = 1
  private quality: Quality = 'auto'
  private started = 0
  private counter = 0
  private bad = 0
  private good = 0
  private warm = 0
  private lastMeter = 0
  private meterFrames = 0
  fps = 0
  constructor(
    readonly canvas: HTMLCanvasElement,
    readonly settings: Settings,
  ) {
    this.renderer = new WebGLRenderer({
      canvas,
      powerPreference: 'high-performance',
      antialias: useMSAA(),
      alpha: false,
      stencil: false,
    })
    this.gpu = adapter(this.renderer.getContext())
    this.software = fallbackAdapter.test(this.gpu)
    this.quality = settings.quality
    this.meter.id = 'meter'
    this.meter.hidden = true
    document.body.appendChild(this.meter)
  }
  mode(gameplay: boolean, cinematic = gameplay && this.cinematic) {
    if (this.cinematic !== cinematic) {
      this.cinematic = cinematic
      this.started = this.counter = this.bad = this.good = this.warm = 0
    }
    if (gameplay !== this.gameplay || this.settings.quality !== this.quality) {
      this.gameplay = gameplay
      this.resetBudget()
    }
    this.resize()
  }
  private resetBudget() {
    this.quality = this.settings.quality
    this.factor = 1
    this.started = this.counter = this.good = this.bad = 0
    this.warm = 0
  }
  resize() {
    this.device = Math.min(devicePixelRatio || 1, 2.5)
    const aspect = innerWidth / innerHeight
    const game = this.gameplay
    const q = this.settings.quality
    const performance = q === 'performance'
    const sw = this.software && q === 'auto'
    // No controls or squadron passes are active in a cutaway. Reinvest
    // that headroom in the exploding ship and retain the flight scaler.
    const cutaway = sw && this.cinematic
    const budget = cutaway
      ? 322000
      : game
        ? q === 'ultra'
          ? 4.15e6
          : q === 'high'
            ? 2.65e6
            : performance
              ? this.software
                ? 126000
                : 750000
              : sw
                ? 205000
                : 2.19e6
        : q === 'ultra'
          ? 4.27e6
          : q === 'performance'
            ? 1.24e6
            : 2.5e6
    const sampling =
      q === 'ultra'
        ? Math.max(this.device, 1.5)
        : !game && this.software
          ? Math.max(this.device, 1.31)
          : this.device
    this.desired = Math.min(sampling, Math.sqrt(budget / (innerWidth * innerHeight)))
    this.ratio = this.desired * (game && !cutaway ? this.factor : 1)
    this.height = Math.max(120, Math.round(innerHeight * this.ratio))
    this.width = Math.round(this.height * aspect)
    const precise = this.height / innerHeight
    this.ratio = precise
    if (this.canvas.width !== this.width || this.canvas.height !== this.height)
      this.renderer.setSize(this.width, this.height, false)
    this.lite = !cutaway && (sw || performance || this.factor < 0.71)
  }
  /** Hysteresis keeps the adaptive scaler from oscillating at vsync. */
  budget(ms: number, t: number) {
    if (this.quality !== this.settings.quality) this.mode(this.gameplay)
    if (this.settings.stats) {
      if (!this.lastMeter || !ms || ms > 700) {
        this.lastMeter = t
        this.meterFrames = 0
      } else this.meterFrames++
      if (t - this.lastMeter > 465) {
        const draw = this.renderer.info.render
        this.fps = Math.round((1000 * this.meterFrames) / (t - this.lastMeter))
        this.lastMeter = t
        this.meterFrames = 0
        this.meter.textContent =
          this.fps + ' FPS  /  ' + draw.calls + ' DRAWS  /  ' + this.width + '×' + this.height
        this.meter.hidden = false
      }
    } else if (this.lastMeter) {
      this.meter.hidden = true
      this.lastMeter = 0
    }
    if (!this.gameplay || this.cinematic || this.quality !== 'auto') return
    if (this.warm < 19) {
      this.warm++
      return
    }
    if (!this.started) this.started = t
    this.counter++
    if (ms > 20) this.bad++
    if (this.counter < 12 || t - this.started < 740) return
    const ratio = this.bad / this.counter
    if (ratio < (this.software ? 0.015 : 0.045)) this.good++
    else this.good = 0
    const floor = this.software ? 0.78 : 0.59
    const reduce = this.software ? 0.065 : 0.128
    const factor = clamp(this.factor + (ratio > reduce ? -0.105 : this.good > 4 ? 0.057 : 0), floor, 1)
    if (Math.abs(factor - this.factor) > 0.035) {
      this.factor = factor
      this.resize()
      this.good = 0
    }
    this.bad = this.started = this.counter = 0
  }
  info() {
    const r = this.renderer.info
    return {
      width: this.width,
      height: this.height,
      quality: this.quality,
      lite: this.lite,
      ratio: this.ratio,
      gpu: this.gpu,
      software: this.software,
      calls: r.render.calls,
      triangles: r.render.triangles,
      textures: r.memory.textures,
      geometries: r.memory.geometries,
      programs: r.programs?.length,
    }
  }
}
