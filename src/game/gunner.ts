import { Euler, Quaternion, Vector3 } from 'three'
import { Controls, FORWARD, RIGHT, UP, type Target } from './actors'
import type { Battle } from './battle'
import type { Hardpoint } from './capital'
import { Approach } from './approach'
import { clamp, gunshipMounts, PERIMETER, smooth } from './data'
import { sphereCast, visible } from './aim'

export type Seat = 'pilot' | 'bow' | 'aft'
export const seatName = { pilot: 'Pilot', bow: 'Bow turret', aft: 'Aft turret' }
type Course = 'track' | 'guard' | 'waypoint'
export type Maneuver = 'Approach' | 'Orbit' | 'Divert' | 'Flank' | 'Intercept' | 'Guard'
const local = new Vector3(),
  delta = new Vector3(),
  radial = new Vector3(),
  tangent = new Vector3()
const normal = new Vector3(),
  cast = new Vector3(),
  tmp = new Vector3(),
  axis = new Vector3(0, 0, 1)
const angle = new Euler()

/** The gunner sits on a physical mount. Its sight is inertially stabilized:
 * bank, strafe, turn and thrust belong to the pilot. The attacker's mark
 * and the helm's destination have separate lifetimes and generation IDs. */
export class Gunner {
  seat: Seat = 'pilot'
  private last: Seat = 'bow'
  private generation = 0
  private yaw = 0
  private pitch = 0
  private yawSpeed = 0
  private pitchSpeed = 0
  readonly previous = new Quaternion()
  readonly facing = new Quaternion()
  readonly forward = new Vector3()
  readonly right = new Vector3()
  readonly up = new Vector3()
  readonly eye = new Vector3()
  readonly mount = new Vector3()
  readonly drive = new Controls()
  readonly destination = new Vector3()
  readonly steerTo = new Vector3()
  private readonly center = new Vector3()
  private readonly approach = new Approach()
  private lastHeading = -35
  private hand = 1
  private avoiding = 0
  private readonly escape = new Vector3()
  mark: Target | null = null
  course: Course = 'track'
  maneuver: Maneuver = 'Approach'
  distance = 0
  orbit = 316
  shot = -1
  fired = 0
  commanded = 0
  private introduced = false
  private precision = false
  private orbitSet = false

  constructor(private readonly b: Battle) {}

  get active() {
    return this.seat !== 'pilot' && this.b.player.kind === 'gunship' && this.b.controlsEnabled
  }
  get bow() {
    return this.seat === 'bow'
  }
  get mountId() {
    return this.bow ? 0 : 3
  }
  get zoom() {
    return this.precision && this.active
  }
  get rate() {
    return this.precision ? 0.92 : 2.28
  }
  get destinationName() {
    return this.course === 'guard'
      ? 'Atlas'
      : this.course === 'waypoint'
        ? 'Waypoint'
        : this.mark?.type === 'system'
          ? this.mark.cap.name + ' · ' + this.mark.designation
          : this.mark?.type === 'craft'
            ? this.mark.elite
              ? 'Talon'
              : this.mark.spec.name
            : 'Reacquiring'
  }
  reset() {
    this.seat = 'pilot'
    this.mark = null
    this.precision = false
    this.course = 'track'
    this.generation = this.yawSpeed = this.pitchSpeed = this.avoiding = 0
    this.approach.reset()
    this.drive.clear()
    this.shot = -1
  }
  station(seat: Seat | 'toggle' | 'swap') {
    const g = this.b,
      p = g.player
    if (p.kind !== 'gunship' || !g.controlsEnabled) return false
    const entering = !this.active
    const next =
      seat === 'toggle'
        ? entering
          ? this.last
          : 'pilot'
        : seat === 'swap'
          ? this.bow
            ? 'aft'
            : 'bow'
          : seat
    if (next === this.seat) return false
    p.lock = 0
    this.yawSpeed = this.pitchSpeed = 0
    this.shot = -1
    g.events.cue('station')
    if (next === 'pilot') {
      this.reset()
      g.events.notice('Pilot controls restored', 'normal', () => this.seat === 'pilot' && p.alive)
      return true
    }
    this.seat = this.last = next
    const sign = this.bow ? 1 : -1
    this.yaw = Math.atan2(-p.dir.x * sign, -p.dir.z * sign)
    this.pitch = Math.asin(clamp(p.dir.y * sign, -0.998, 0.998))
    this.frame()
    this.previous.copy(this.facing)
    this.sync()
    if (entering) {
      if (!this.introduced && g.time > 4.6) {
        g.events.call('copilot')
        this.introduced = true
      }
      this.orbitSet = false
      if (
        !p.target ||
        (p.target.type === 'craft' && p.target.gen !== p.targetGen) ||
        !this.order(p.target, true)
      ) {
        if (!g.objective || !this.order(g.objective, true)) this.order('guard', true)
      }
    }
    g.events.notice(
      seatName[next] + '  ·  Copilot has the helm',
      'reward',
      () => this.seat === next && this.active,
    )
    return true
  }
  /** Manual targeting never changes course by itself. Map marks and a
   * dedicated approach order are explicit instructions to the copilot. */
  order(to: Target | 'guard', quiet = false) {
    if (
      !this.active ||
      (to !== 'guard' && (!to.alive || !to.team || (to.type === 'system' && !to.vulnerable)))
    )
      return false
    this.course = to === 'guard' ? 'guard' : 'track'
    this.mark = to === 'guard' ? null : to
    this.generation = this.mark?.type === 'craft' ? this.mark.gen : 0
    this.destination.copy(to === 'guard' ? this.b.atlas.p : to.p)
    this.ack(quiet)
    return true
  }
  /** Preview and confirmation share one world-space solution. Reading a
   * candidate cannot turn the ship, spend an order or cancel a diversion. */
  plotWaypoint(out: Vector3, x: number, z: number, y = this.b.player.p.y) {
    if (!this.active || !Number.isFinite(x * x + z * z + y * y)) return false
    out.set(x, y, z)
    if (out.lengthSq() > (PERIMETER - 850) ** 2) out.setLength(PERIMETER - 850)
    // An empty XZ chart coordinate means an orbit at the present altitude.
    // If it lands in a hull, lift the orbit clear of the local superstructure.
    for (const c of this.b.caps) {
      if (c.active && c.surface(out) < 290) out.y = c.p.y + c.shieldSize.y + 143
    }
    return true
  }
  waypoint(x: number, z: number, y = this.b.player.p.y) {
    if (!this.plotWaypoint(this.destination, x, z, y)) return false
    this.mark = null
    this.course = 'waypoint'
    this.ack(false)
    return true
  }
  private ack(quiet: boolean) {
    this.approach.reset()
    this.avoiding = 0
    const p = this.b.player
    this.hand = delta.subVectors(this.destination, p.p).dot(p.right) >= 0 ? 1 : -1
    if (!this.orbitSet)
      this.orbit = this.mark?.type === 'system' && this.mark.cap.kind === 'corvette' ? 180 : 316
    if (quiet) return
    this.commanded++
    if (this.b.time > this.lastHeading + 39 && this.course !== 'guard') {
      this.lastHeading = this.b.time
      this.b.events.call('heading')
    }
    this.b.events.cue('acquired')
    const order = this.commanded
    this.b.events.notice(
      'Copilot to ' + this.destinationName,
      'reward',
      () => this.active && this.commanded === order,
    )
  }

  private frame() {
    this.facing.setFromEuler(angle.set(this.pitch, this.yaw, 0, 'YXZ'))
    this.forward.copy(FORWARD).applyQuaternion(this.facing)
    this.right.copy(RIGHT).applyQuaternion(this.facing)
    this.up.copy(UP).applyQuaternion(this.facing)
  }

  sync() {
    const p = this.b.player
    const [x, y, z, r] = gunshipMounts[this.bow ? 0 : 1]
    this.mount.set(this.bow ? x : -x, y + 0.64 * r, z)
    this.eye.copy(this.mount).applyAxisAngle(axis, p.bank).applyQuaternion(p.q).add(p.p)
    this.eye.addScaledVector(this.up, 0.62)
  }

  aim(dt: number) {
    const g = this.b,
      i = g.inputs
    this.previous.copy(this.facing)
    this.precision = i.brake
    this.yawSpeed += (this.rate * clamp(i.yaw, -1, 1) - this.yawSpeed) * smooth(27, dt)
    this.pitchSpeed += (this.rate * clamp(i.pitch, -1, 1) - this.pitchSpeed) * smooth(27, dt)
    this.yaw -= this.yawSpeed * dt
    this.pitch = clamp(this.pitch + this.pitchSpeed * dt, -1.55, 1.55)
    this.frame()
    if (i.navigate) {
      const mark = g.player.target
      if (mark?.alive && (mark.type === 'system' || mark.gen === g.player.targetGen)) this.order(mark)
      else {
        tmp.copy(g.player.p).addScaledVector(this.forward, 2100)
        this.waypoint(tmp.x, tmp.z, tmp.y)
      }
    }
    if (i.power !== 0) this.orbitSet = true
    this.orbit = clamp(this.orbit - i.power * dt * 175, 180, 810)
    this.pilot(dt)
  }

  private approachNormal(t: Hardpoint) {
    const c = t.cap
    if (t.system === 'engine') normal.set(c.s, 0, c.c)
    else if (t.system === 'hangar') {
      if (c.kind === 'dreadnought' || c.kind === 'corvette') normal.set(-c.c, 0, c.s)
      else normal.set(c.s, 0, c.c).multiplyScalar(c.station ? 1 : -1)
    } else normal.set(0, t.ventral ? -1 : 1, 0)
  }

  private plan(dt: number) {
    const g = this.b,
      p = g.player
    let t = this.mark
    if (this.course === 'track') {
      if (!t?.alive || (t.type === 'craft' ? t.gen !== this.generation : !t.vulnerable)) {
        const fallback =
          (t?.type === 'system' && t.cap.active ? g.pickObjective(p.p, t.cap) : null) || g.objective
        if (!fallback || !this.order(fallback, true)) this.order('guard', true)
        t = this.mark
      }
      if (t) this.destination.copy(t.p)
    }
    if (this.course === 'guard') this.destination.copy(g.atlas.p)
    const distance = (this.distance = p.p.distanceTo(this.destination))
    const center = this.center.copy(this.destination)
    normal.set(0, 1, 0)
    if (t?.type === 'system') {
      const hidden = !visible(p.p, t, g.caps)
      this.approach.update(p, t, g.caps, hidden, dt)
      if (this.approach.active) {
        this.maneuver = 'Flank'
        this.steerTo.copy(this.approach.point)
        return
      }
      this.approachNormal(t)
      // A stand-off firing orbit stays above the mount or behind the drive.
      center.addScaledVector(
        normal,
        t.radius + Math.min(256, this.orbit * (t.cap.kind === 'corvette' ? 0.31 : 0.49)),
      )
      if (t.cap.station && t.system === 'core') {
        // Loiter along the exposed axial approach to the trench.
        t.cap.toLocal(p.p, local)
        const sign = local.z > 0 ? 1 : -1
        t.cap.toWorld(tmp.set(0, 144, sign * 782), center)
      }
    } else if (t) center.addScaledVector(t.v, Math.min(1.42, distance / 220))
    else if (this.course === 'guard') center.addScaledVector(UP, 302)
    const r = this.course === 'guard' ? Math.min(this.orbit, 306) : this.orbit
    radial.subVectors(p.p, center)
    const alt = radial.dot(normal)
    radial.addScaledVector(normal, -alt)
    const lateral = radial.length()
    if (lateral < 0.01) radial.set(1, 0, 0)
    else radial.multiplyScalar(1 / lateral)
    tangent.crossVectors(radial, normal).multiplyScalar(this.hand)
    const distance2 = center.distanceToSquared(p.p)
    if (distance2 > (r + 280) ** 2) {
      this.maneuver = t?.type === 'craft' ? 'Intercept' : 'Approach'
      this.steerTo.copy(center).addScaledVector(tangent, r * 0.67)
    } else {
      this.maneuver = this.course === 'guard' ? 'Guard' : 'Orbit'
      this.steerTo
        .copy(p.p)
        .addScaledVector(radial, clamp(r - lateral, -275, 265))
        .addScaledVector(normal, -alt)
        .addScaledVector(tangent, Math.min(181, r * 0.59))
    }
  }

  private avoid() {
    const p = this.b.player
    const range = 132 + p.v.length() * 1.72
    cast.copy(p.dir).multiplyScalar(range)
    let nearest = 2
    for (const c of this.b.caps) {
      if (!c.active || p.p.distanceToSquared(c.p) > (c.bound + range + 72) ** 2) continue
      const f = c.cast(p.p, cast, p.radius + 26, normal)
      if (f < nearest) {
        nearest = f
        this.escape.copy(normal)
      }
      for (const mount of c.points) {
        if (!mount.alive || mount.system === 'hangar') continue
        const hit = sphereCast(p.p, cast, mount.p, mount.radius + p.radius + 17)
        if (hit >= nearest) continue
        nearest = hit
        this.escape.copy(p.p).addScaledVector(cast, hit).sub(mount.p).normalize()
      }
    }
    if (nearest <= 1 && this.escape.dot(p.dir) < 0.35) {
      // A head-on approach needs a tangent as well as the surface normal.
      this.escape.addScaledVector(p.up, this.escape.y < 0 ? -0.61 : 0.61).normalize()
      this.avoiding = 0.9
    }
    if (this.avoiding > 0) {
      this.steerTo.copy(p.p).addScaledVector(this.escape, 430)
      this.maneuver = 'Divert'
    }
  }

  private pilot(dt: number) {
    const g = this.b,
      p = g.player,
      i = this.drive
    this.avoiding -= dt
    this.plan(dt)
    this.avoid()
    i.clear()
    delta.subVectors(this.steerTo, p.p)
    const range = delta.length()
    delta.normalize()
    const dot = delta.dot(p.dir)
    i.yaw = clamp(delta.dot(p.right) * 2.5, -1, 1)
    i.pitch = clamp(delta.dot(p.up) * 2.5, -1, 1)
    if (dot < 0 && Math.abs(i.yaw) + Math.abs(i.pitch) < 0.2) i.yaw = this.hand
    i.brake = this.avoiding > 0 || dot < 0.21
    i.boost =
      !i.brake &&
      dot > 0.91 &&
      range > (g.inputs.boost ? 570 : 1090) &&
      this.maneuver !== 'Orbit' &&
      this.maneuver !== 'Guard'
    const throttle = range > 700 ? 1 : range > 360 ? 0.84 : 0.55
    i.power = Math.abs(p.throttle - throttle) < 0.018 ? 0 : Math.sign(throttle - p.throttle)
  }
}
