import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { Battle } from '../src/game/battle'
import { Approach, clearRun } from '../src/game/approach'
import { visible } from '../src/game/aim'
import { PERIMETER, levels } from '../src/game/data'

test('flank cues clear the moving hull and expose the selected system from above and below', () => {
  const planner = new Approach()
  const local = new Vector3()
  let blocked = 0
  for (const level of levels) {
    const b = new Battle(level, 'bomber')
    const ship = b.player
    for (const cap of b.caps) {
      if (!cap.team || (level === 1 && cap.kind === 'dreadnought')) continue
      cap.holding = false
      cap.shield = 0
      cap.coreOpen = true
      for (const target of cap.points) {
        if (target.system === 'shield') continue
        // Uniform spherical sampling around both carriers, both corvettes,
        // the Citadel and the final flagship, including underside approaches.
        for (let i = 0; i < 80; i++) {
          const az = i * 2.39996323,
            y = 1 - ((i + 0.5) / 80) * 2,
            r = Math.sqrt(1 - y * y)
          local.set(Math.cos(az) * r, y, Math.sin(az) * r).multiplyScalar(cap.bound * 1.08)
          cap.toWorld(local, ship.p)
          if (
            ship.p.length() > PERIMETER - 240 ||
            visible(ship.p, target, b.caps) ||
            b.caps.some((c) => c.surface(ship.p) < 25)
          )
            continue
          ship.dir.subVectors(target.p, ship.p).normalize()
          blocked++
          planner.reset()
          planner.update(ship, target, b.caps, true, 0.47)
          assert.ok(!planner.active)
          planner.update(ship, target, b.caps, true, 0.03)
          assert.ok(planner.active, cap.kind + ' ' + target.system + ' from ' + i)
          assert.ok(clearRun(ship, planner.point, b.caps))
          assert.ok(visible(planner.point, target, b.caps))
          assert.ok(planner.point.length() < PERIMETER)
          planner.update(ship, target, b.caps, false, 0.016)
          assert.ok(!planner.active)
        }
      }
    }
  }
  assert.ok(blocked > 2000)
})

test('a blocked attack does not gain a false missile lock, moving cues follow the parent hull', () => {
  const b = new Battle(4, 'gunship'),
    c = b.enemy,
    p = b.player
  c.shield = 0
  for (const point of c.points) if (point.system === 'shield') point.hp = 0
  const engine = c.find('engine')!
  c.toWorld(new Vector3(0, 270, -3030), p.p)
  p.v.set(0, 0, 0)
  p.throttle = 0
  p.aimAt(engine.p.x, engine.p.y, engine.p.z)
  b.flight.target(engine)
  for (let i = 0; i < 43; i++) b.flight.tick(1 / 60)
  assert.ok(b.flight.obscured && b.flight.approach.active)
  assert.equal(p.target, engine)
  assert.equal(p.lock, 0)
  const before = b.flight.approach.point.clone()
  c.p.x += 3
  b.flight.tick(1 / 60)
  assert.ok(Math.abs(b.flight.approach.point.x - before.x - 3) < 0.001)
  b.settings.hints = false
  b.flight.tick(1 / 60)
  assert.ok(!b.flight.approach.active)
  b.settings.hints = true
  for (let i = 0; i < 35; i++) b.flight.tick(1 / 60)
  assert.ok(b.flight.approach.active)
  b.flight.clearLock()
  assert.ok(!b.flight.approach.active)
})
