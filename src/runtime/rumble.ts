import type { SoundCue } from '../game/actors'

// Duration in ms, heavy motor, light motor, interruption priority.
// Only local flight events reach the actuator. A continuous repeater
// cannot preempt the distinct low-frequency pulse of a hull strike.
type Impulse = readonly [number, number, number, number]
const pattern: Partial<Record<SoundCue, Impulse>> = {
  interceptor: [28, 0, 0.12, 1],
  strike: [39, 0.05, 0.21, 1],
  bomber: [75, 0.18, 0.32, 1],
  gunship: [63, 0.25, 0.3, 1],
  ion: [74, 0.1, 0.34, 1],
  missile: [97, 0.24, 0.44, 2],
  boost: [128, 0.24, 0.11, 2],
  slide: [71, 0.08, 0.18, 2],
  evade: [210, 0.29, 0.31, 3],
  crash: [280, 0.94, 0.34, 5],
  scrape: [103, 0.18, 0.33, 3],
  brace: [194, 0.46, 0.12, 3],
  salvo: [227, 0.22, 0.08, 2],
  acquired: [48, 0.03, 0.29, 2],
  shield: [95, 0.08, 0.58, 3],
  hurt: [165, 0.71, 0.21, 4],
  repair: [172, 0.13, 0.19, 2],
  fleet: [201, 0.26, 0.12, 2],
  warp: [336, 0.38, 0.08, 3],
  detonate: [365, 0.64, 0.3, 4],
}
type Motors = Pick<GamepadHapticActuator, 'playEffect' | 'reset'>

/** The vibration API is optional and controllers can disappear mid-pulse.
 * Rejected driver promises must never interrupt input or audio. */
export class Rumble {
  private last?: Motors
  private unsupported?: Motors
  private priority = 0
  private until = 0
  pulse(cue: SoundCue, motors: Motors | null | undefined, now = performance.now()) {
    const hit = pattern[cue]
    if (!hit || !motors || this.unsupported === motors || typeof motors.playEffect !== 'function') return
    const [duration, strongMagnitude, weakMagnitude, priority] = hit
    if (this.last === motors && now < this.until && priority <= this.priority) return
    this.last = motors
    this.priority = priority
    this.until = now + duration
    try {
      void motors
        .playEffect('dual-rumble', { startDelay: 0, duration, strongMagnitude, weakMagnitude })
        .catch(() => {
          this.unsupported = motors
        })
    } catch {
      this.unsupported = motors
    }
  }
  stop() {
    const motors = this.last
    this.last = undefined
    if (!motors) return
    try {
      void motors.reset?.().catch(() => {})
    } catch {
      // Some controllers expose playEffect without a usable reset method.
    }
  }
}
