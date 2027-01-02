import test from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/game/battle'
import { Vector3 } from 'three'
import { gunshipMounts, PERIMETER, STEP } from '../src/game/data'
import { visible } from '../src/game/aim'
import { MapCursor } from '../src/ui/mapCursor'

test('gun stations are restricted to a deployed gunship and do not create a replacement unit', () => {
  for (const frame of ['strike', 'bomber', 'interceptor'] as const) {
    const b = new Battle(3, frame)
    assert.equal(b.gunner.station('bow'), false)
    assert.equal(b.gunner.waypoint(0, 0), false)
  }
  const b = new Battle(2, 'gunship'),
    p = b.player,
    g = b.gunner,
    gen = p.gen
  b.inputs.seat = 'toggle'
  b.tick()
  assert.equal(g.seat, 'bow')
  assert.equal(b.inputs.seat, '')
  assert.equal(p.gen, gen)
  const slots = b.roster.teams[0].reduce((n, u) => n + (u.alive ? (u.kind === 'gunship' ? 3 : 1) : 0), 0)
  assert.equal(slots, 20)
  b.inputs.seat = 'swap'
  b.tick()
  assert.equal(g.seat, 'aft')
  assert.ok(g.forward.dot(p.dir) < -0.999)
  b.inputs.seat = 'toggle'
  b.tick()
  assert.equal(g.seat, 'pilot')
  assert.equal(g.active, false)
  b.inputs.seat = 'toggle'
  b.tick()
  assert.equal(g.seat, 'aft')
  b.dock()
  assert.ok(!g.active && g.mark === null)
  assert.equal(g.station('bow'), false)
})

test('each stabilized gun shoots from its own trunnion while the automatic gun takes another mount', () => {
  for (const seat of ['bow', 'aft'] as const) {
    const b = new Battle(2, 'gunship'),
      p = b.player,
      g = b.gunner
    p.p.set(40, 3850, 570)
    p.aimAt(0, 3850, -1000)
    p.bank = 0.35
    b.flight.target(null)
    assert.ok(g.station(seat))
    const n = seat === 'bow' ? 0 : 1
    const [x, y, z, r] = gunshipMounts[n]
    assert.ok(g.mount.distanceTo(new Vector3(n ? -x : x, y + 0.64 * r, z)) < 1e-6)
    b.combat.cannon(p)
    assert.equal(b.ordnance.active.length, n ? 1 : 2)
    const at = g.eye
      .clone()
      .addScaledVector(g.up, -0.62)
      .addScaledVector(g.forward, r * 2.31)
    for (const q of b.ordnance.active) {
      assert.ok(Math.abs(q.p.distanceTo(at) - r * 0.44) < 1e-5)
      assert.ok(q.v.clone().normalize().dot(g.forward) > 0.999)
    }
    const enemy = b.roster.teams[1][0]
    enemy.p
      .copy(p.p)
      .addScaledVector(g.forward, 190)
      .addScaledVector(p.right, n ? -40 : 40)
    enemy.v.setScalar(0)
    b.combat.automated(p)
    assert.equal(b.combat.guns[g.mountId].gen === p.gen, false)
    assert.ok(b.combat.guns.some((a) => a.gen === p.gen))
    b.inputs.brake = true
    b.inputs.yaw = 1
    const before = g.forward.clone()
    for (let i = 0; i < 60; i++) b.flight.tick(STEP)
    assert.equal(g.zoom, true)
    assert.ok(before.angleTo(g.forward) > 0.73 && before.angleTo(g.forward) < 0.94)
    assert.ok(g.forward.angleTo(p.dir) > 0.38)
    assert.ok(p.v.dot(p.dir) > 0)
    b.inputs.evade = b.inputs.action = b.inputs.pulse = true
    b.flight.tick(STEP)
    assert.ok(p.brace > 0 && p.specialCd > 0 && p.pulseCd > 0 && p.roll === 0)
  }
})

test('targeting, piloting and the tactical map keep separate marks and reject recycled fighters', () => {
  const b = new Battle(4, 'gunship'),
    g = b.gunner,
    p = b.player,
    map = new MapCursor()
  const escort = b.caps[2].find('shield')!
  const enemy = b.roster.teams[1][3]
  b.flight.target(escort)
  g.station('bow')
  assert.equal(g.mark, escort)
  assert.equal(g.orbit, 180)
  b.flight.target(enemy)
  b.tick()
  assert.equal(g.mark, escort)
  b.inputs.navigate = true
  b.tick()
  assert.equal(g.mark, enemy)
  enemy.assign('strike', false, 'defend')
  b.tick()
  assert.ok(g.mark !== enemy)
  map.begin(1000, 750)
  map.chart(10, 20, 850, 700, 510, 400, 0.1)
  map.move(0.3, 0.2, false)
  assert.ok(map.choose(b, false))
  assert.equal(g.course, 'waypoint')
  assert.equal(g.destination.x, -2100)
  assert.equal(g.destination.z, -2500)
  const h = p.p.y
  assert.equal(g.destination.y, h)
  map.move(0.95, 0.9, false)
  assert.ok(!map.choose(b, false))
  assert.equal(g.waypoint(NaN, 0), false)
  assert.ok(g.waypoint(54000, -4000))
  assert.ok(g.destination.length() < PERIMETER - 700)
  map.pin(escort, 950, 675, 8)
  assert.ok(map.choose(b, false))
  assert.equal(g.mark, escort)
  assert.equal(p.target, escort)
  map.pin('guard', 100, 600, 8)
  map.move(0.1, 0.8, false)
  assert.ok(map.choose(b, true))
  assert.equal(g.course, 'guard')
  assert.equal(b.ai.order, 'guard')
})

test('the copilot gets under real fields, with a firing solution on a moving dorsal, ventral or engine target', () => {
  for (const [level, id, type] of [
    [2, 1, 'shield'],
    [3, 1, 'ventral'],
    [4, 2, 'engine'],
    [4, 1, 'battery'],
  ] as const) {
    const b = new Battle(level, 'gunship'),
      p = b.player,
      g = b.gunner
    const c = b.caps[id],
      target = type === 'ventral' ? c.points.find((t) => t.ventral)! : c.find(type)!
    b.flight.target(target)
    g.station('bow')
    const dir = g.forward.clone()
    let firing = 0
    // Isolate steering and physical collision, with no enemy weapons.
    for (let i = 0; i < 110 / STEP; i++) {
      p.snapshot()
      b.time += STEP
      b.tickCount++
      p.ttl += STEP
      p.collisionCd -= STEP
      for (const cap of b.caps) b.fleet.update(cap, STEP)
      b.flight.tick(STEP)
      if (g.distance < 880 && c.inside(g.eye) && visible(g.eye, target, b.caps)) firing += STEP
    }
    assert.equal(p.shield, p.maxShield)
    assert.ok(g.forward.dot(dir) > 0.99999)
    assert.ok(firing > 10, level + ' / ' + type + ' clear for ' + firing + 's')
  }
})

test('the chart previews an achievable firing orbit without changing orders and disambiguates every mount', () => {
  const map = new MapCursor()
  for (const level of [2, 3, 4] as const) {
    const b = new Battle(level, 'gunship'),
      g = b.gunner
    for (const c of b.caps) {
      assert.equal(new Set(c.points.map((t) => t.designation)).size, c.points.length)
      for (const t of c.points) assert.equal(t.designation.toUpperCase(), t.label)
    }
    const c = b.enemy
    b.player.p.y = c.p.y
    map.begin(1200, 840)
    map.chart(5, 5, 1190, 830, 600 - c.p.x * 0.018, 420 - c.p.z * 0.018, 0.018)
    map.move(0.5, 0.5, false)
    assert.equal(map.preview(b), null)
    g.station('bow')
    const oldMark = g.mark,
      oldPoint = g.destination.clone()
    const over = map.preview(b)!
    assert.ok(over && !over.clipped)
    assert.ok(over.point.y > c.p.y + c.shieldSize.y)
    assert.equal(g.mark, oldMark)
    assert.equal(g.commanded, 0)
    assert.ok(g.destination.equals(oldPoint))
    assert.ok(map.choose(b, false))
    assert.ok(g.destination.equals(over.point))
    assert.equal(g.commanded, 1)
    const issued = g.destination.clone()
    map.move(0.98, 0.96, false)
    const rim = map.preview(b)!
    assert.ok(rim && rim.clipped && rim.point.length() < PERIMETER - 700)
    assert.ok(g.destination.equals(issued))
    assert.ok(map.choose(b, false))
    assert.ok(g.destination.equals(rim.point))
    map.pin('guard', map.x, map.y, 25)
    assert.equal(map.preview(b), null)
    map.close()
  }
})
