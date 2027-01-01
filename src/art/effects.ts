import { Vector3, type Frustum, Sphere } from 'three'
import type { Effect } from '../game/actors'
import { clamp, random, type Side } from '../game/data'
import { Clouds } from './clouds'
import { Lights } from './light'
import type { Battle } from '../game/battle'

const scratch = new Vector3(),
  end = new Vector3(),
  a = new Vector3(),
  b = new Vector3()
const sphere = new Sphere()
const FIRE = 0xff5011,
  ICE = 0x28ceff,
  EMBERS = 0xff9f32,
  RED = 0xff273d
const rng = random(1931)
const PULSE = 0,
  SPARK = 1,
  CLOUD = 2,
  BEAM = 3,
  ARC = 4,
  FLASH = 5,
  WARP = 6
class Particle {
  readonly origin = new Vector3()
  readonly velocity = new Vector3()
  type = 0
  age = 0
  life = 0
  size = 0
  energy = 0
  color = 0
  seed = 0
  fire = 0
}

/** A short-lived optical event pool, separate from authoritative projectiles.
 * Even a whole capital breakup cannot affect the combat RNG or tick budget. */
export class Effects {
  readonly gas = new Clouds()
  readonly lights = new Lights(4608)
  private pool = Array.from({ length: 1952 }, () => new Particle())
  private next = 0
  private active: Particle[] = []
  private smokeTimer = 0
  private spare: Particle[] = []
  lite = false
  shake = 0
  glare = 0
  recoil = 0
  get count() {
    return this.active.length
  }
  private particle(
    type: number,
    origin: Vector3,
    life: number,
    size: number,
    color: number,
    power = 1,
    velocity?: Vector3,
  ) {
    let p = this.spare.pop()
    if (!p && this.next < this.pool.length) p = this.pool[this.next++]
    if (!p) return
    p.type = type
    p.age = 0
    p.life = life
    p.size = size
    p.color = color
    p.energy = power
    p.seed = rng() * 137
    p.fire = 0
    p.origin.copy(origin)
    if (velocity) p.velocity.copy(velocity)
    else p.velocity.set(0, 0, 0)
    this.active.push(p)
    return p
  }
  private spray(
    origin: Vector3,
    count: number,
    speed: number,
    life: number,
    r: number,
    color: number,
    energy: number,
    flare = false,
  ) {
    count = this.lite ? Math.max(1, Math.floor(count * 0.52)) : count
    for (let i = 0; i < count; i++) {
      const y = rng() * 2 - 1,
        xz = Math.sqrt(1 - y * y),
        azimuth = rng() * Math.PI * 2
      scratch
        .set(xz * Math.sin(azimuth), y, xz * Math.cos(azimuth))
        .multiplyScalar(speed * (0.38 + 0.8 * rng()))
      if (flare) scratch.z += 76
      this.particle(
        SPARK,
        origin,
        life * (0.48 + rng() * 0.7),
        r * (0.68 + rng() * 0.53),
        color,
        energy,
        scratch,
      )
    }
  }
  private smoke(origin: Vector3, size: number, speed: number, life: number, power: number, flame: number) {
    scratch.set(rng() - 0.5, rng() - 0.32, rng() - 0.5).multiplyScalar(speed)
    const p = this.particle(CLOUD, origin, life, size, FIRE, power, scratch)
    if (p) p.fire = flame
  }
  add(type: Effect, p: Vector3, r: number, team: Side, target?: Vector3, listener?: Vector3) {
    const hue = team ? RED : ICE
    const distance = listener ? p.distanceTo(listener) : 0
    switch (type) {
      case 'blast':
      case 'system':
      case 'core':
      case 'flak': {
        const core = type === 'core',
          heavy = type === 'system' || core,
          flak = type === 'flak'
        const scale = flak ? 0.64 : core ? 2.89 : heavy ? 1.76 : 1.04
        this.particle(FLASH, p, 0.51 * scale, r * 1.67, FIRE, 1.08)
        if (!flak)
          this.particle(PULSE, p, 0.84 * scale, r * (core ? 1.71 : 1.59), heavy ? 0xffaa5f : EMBERS, 0.53)
        this.spray(
          p,
          flak ? 10 : heavy ? 49 : 19,
          r * (flak ? 2.54 : core ? 1 : 3.13),
          0.88 * scale,
          Math.max(0.37, r * (heavy ? 0.028 : 0.035)),
          EMBERS,
          1.04,
        )
        if (heavy) this.spray(p, 24, r * 1.64, 1.32 * scale, Math.max(0.88, r * 0.014), 0xffeaab, 1.1)
        const amount = flak ? 1 : core ? 14 : heavy ? 7 : 3
        for (let i = 0; i < amount; i++) {
          this.smoke(
            p,
            r * (0.43 + 0.49 * rng()),
            r * (i === 0 ? 0.19 : core ? 0.6 : 1.78),
            scale * (0.78 + rng() * 0.68),
            0.81,
            flak ? 0.85 : i === 0 ? 1.68 : 1.05 + rng() * 0.3,
          )
        }
        if (heavy || distance < 133)
          this.shake = Math.max(
            this.shake,
            core ? 1.37 : (heavy ? 0.86 : 0.39) * clamp(780 / (distance + 96)),
          )
        break
      }
      case 'jump':
        this.particle(WARP, p, 1.64, r, ICE)
        this.particle(PULSE, p, 1.4, r * 2.31, 0x8effff, 0.95)
        this.spray(p, 85, 1280, 1.3, 5.51, 0xa3dcff, 0.9)
        this.glare = 0.81
        this.shake = 1
        break
      case 'trail':
        this.particle(FLASH, p, 0.093, r * 2.01, ICE, 0.73)
        this.recoil = Math.min(1.5, this.recoil + 0.57)
        break
      case 'spark':
      case 'shield': {
        const shield = type === 'shield'
        this.particle(FLASH, p, 0.178, r * 1.94, shield ? hue : FIRE, 0.97)
        this.spray(p, shield ? 4 : 6, 61 + r * 1.4, 0.354, 0.36, shield ? hue : EMBERS, 1.03)
        break
      }
      case 'shock':
        this.particle(PULSE, p, 0.98, r, hue, 0.73)
        break
      case 'chain':
        if (target) this.particle(ARC, p, r > 4 ? 0.23 : 0.13, r, hue, 0.98, target)
        break
      case 'beam':
        if (target) {
          this.particle(BEAM, p, r > 5 ? 0.91 : 0.24, r, hue, 1.2, target)
          this.particle(FLASH, target, 0.51, r * 9, hue, 1.4)
          this.spray(target, 17, r * 12, 0.968, r * 0.23, EMBERS, 0.96)
          if (r > 5 && distance < 1100) this.shake = Math.max(this.shake, 0.42)
        }
        break
      case 'repair':
      case 'fleet':
        this.particle(PULSE, p, 1.09, r, team ? 0xff427a : type === 'fleet' ? 0x39e1ff : 0x55ffad, 0.66)
        this.spray(p, 21, 67, 0.78, 0.49, team ? RED : type === 'fleet' ? ICE : 0x4dfdbf, 0.91)
        break
      case 'boost':
        this.spray(p, 12, 44, 0.38, 0.31, ICE, 0.56)
        this.shake = Math.max(0.18, this.shake)
        break
      case 'flare':
        this.spray(p, 27, 89, 1.38, 0.95, 0xffefaa, 1.36, true)
        this.shake = Math.max(0.36, this.shake)
        break
    }
  }
  /**
   * Advance ages independently, then compact by swap. Kept separate from
   * draw so frames above 60 Hz can reuse a complete effect state.
   */
  advance(battle: Battle, dt: number) {
    this.glare = Math.max(0, this.glare - dt * 1.92)
    this.shake *= Math.exp(-dt * 4.57)
    this.recoil *= Math.exp(-dt * 22)
    const list = this.active
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i]
      p.age += dt
      if (p.age >= p.life) {
        this.spare.push(p)
        const last = list.pop()!
        if (i < list.length) list[i] = last
      }
    }
    this.smokeTimer -= dt
    if (this.smokeTimer > 0) return
    this.smokeTimer = this.lite ? 0.33 : 0.19
    for (const cap of battle.caps) {
      if (!cap.active || cap.jump) continue
      for (const p of cap.points) {
        if (p.ratio > 0.38) continue
        if (p.hp > 0 && rng() > 0.5) continue
        a.copy(p.p)
        const size = p.radius
        a.y += size * 0.11
        a.x += size * (rng() - 0.5) * 0.52
        a.z += size * (rng() - 0.5) * 0.44
        const q = this.particle(CLOUD, a, 1.16 + rng() * 0.8, size * 1.07, FIRE, 0.54)
        if (q) {
          q.velocity.set(rng() - 0.45, rng() * 0.7 + 0.6, 0.31 + rng() * 0.34).multiplyScalar(size * 0.93)
          q.fire = rng() * 0.51 + 0.12
        }
        if (rng() > 0.64) this.spray(a, 6, size * 1.21, 0.76, 0.72, EMBERS, 0.86)
      }
    }
    for (const u of battle.units)
      if (u.alive && u.ratio < 0.26 && rng() < 0.8)
        this.smoke(u.p, u.radius * 1.4, u.radius, 0.78, 0.43, 0.76)
  }
  draw(frustum: Frustum, eye: Vector3) {
    const l = this.lights
    const gas = this.gas
    gas.begin()
    for (const p of this.active) {
      const x = p.age / p.life,
        k = 1 - x
      const z = p.age * (1 - x * 0.33)
      const r = p.size
      const color = p.color
      const o = p.origin
      const v = p.velocity
      const power = p.energy * k
      if (p.type === BEAM) {
        const w = r * (0.66 + 0.34 * Math.cos(x * 67))
        l.ray(o, v, w * 1.21, color, power * 1.23)
        l.ray(o, v, w * 5.37, color, power * 0.38)
        l.ray(o, v, w * 0.48, 0xffe8e4, power)
        l.flare(o, 22 * r, color, power)
        continue
      }
      if (p.type === ARC) {
        const n = this.lite ? 4 : 8
        const reach = Math.min(54, o.distanceTo(v) * 0.133)
        a.copy(o)
        for (let i = 1; i <= n; i++) {
          const j = p.seed + i * 73 + Math.floor(x * 7) * 19.34
          b.copy(o).lerp(v, i / n)
          if (i < n) {
            b.x += Math.sin(j * 1.73) * reach
            b.y += Math.sin(j * 1.91) * reach
            b.z += Math.cos(j * 2.09) * reach
          }
          l.ray(a, b, r, color, power)
          l.ray(a, b, r * 3, color, power * 0.36)
          a.copy(b)
        }
        continue
      }
      a.copy(o).addScaledVector(v, z)
      sphere.center.copy(a)
      sphere.radius = r * (p.type === WARP ? 4 : 2) + 6
      if (!frustum.intersectsSphere(sphere)) continue
      switch (p.type) {
        case SPARK:
          end.copy(a).addScaledVector(v, -Math.min(0.097, p.age * 0.37 + 0.008))
          l.draw(7, a, end, r, 0.21 * r, color, power)
          if (!this.lite && r > 0.6) l.hot(a, r * 3.57, color, power * 0.54)
          break
        case CLOUD:
          gas.draw(a, r * (0.28 + 0.88 * Math.sqrt(x)), x, p.seed, p.fire, p.energy)
          break
        case PULSE: {
          const radius = r * (0.17 + 0.83 * Math.sqrt(x))
          if (a.distanceToSquared(eye) > radius * radius * 0.149) l.ring(a, radius, color, power)
          break
        }
        case FLASH: {
          const f = clamp((a.distanceTo(eye) / r) * 0.69) * power
          l.glow(a, r * (1 + x), color, f)
          l.hot(a, r * k * 0.9, color, f * 0.98)
          l.flare(a, r * 2.11, color, f * k)
          break
        }
        case WARP:
          l.flare(a, r * 6, 0xaee6ff, k * 1.8)
          l.glow(a, r * 2.6, 0x549bff, k * 1.28)
          l.hot(a, r * k * 1.67, ICE, k * 2.1)
          break
      }
    }
    gas.end()
  }
  dispose() {
    this.lights.dispose()
    this.gas.dispose()
  }
}
