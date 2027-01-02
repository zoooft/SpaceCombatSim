import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { Battle, JUMP_TIME } from '../src/game/battle'
import { type Hardpoint, FIELD_RESET, sector } from '../src/game/capital'
import { fieldHit } from '../src/game/arsenal'
import { levels, REBUILD, STEP } from '../src/game/data'
import { breakMount } from './fixtures'

function steps(n: number, tick: () => void) {
  for (let i = 0; i < n; i++) tick()
}

test('all hardware lives under its own field and every hull has independent ventral coverage', () => {
  for (const level of levels) {
    for (const c of sector(level)) {
      for (const h of c.points) assert.ok(c.inside(h.p), c.name + ' ' + h.name)
      assert.ok(c.points.some((p) => p.ventral && p.vulnerable))
      assert.ok(c.station || c.live('engine') >= 2)
      assert.equal(c.capacity, c.maxShield)
    }
  }
})

test('a projectile from outside drains energy at the surface, never a selected emitter or its pedestal', () => {
  const b = new Battle(2)
  const c = b.caps[1],
    t = c.find('shield')!
  const p = b.player,
    dir = new Vector3(0, -1, 0)
  const start = t.p.clone().addScaledVector(dir, -670)
  const q = b.ordnance.allocate(p, 0, 'missile', start, dir, 530, 285, 2, t)!
  q.splash = 880
  const expected = fieldHit(q)
  steps(100, () => b.combat.tick(STEP))
  assert.equal(b.ordnance.active.length, 0)
  assert.equal(c.shield, c.maxShield - expected)
  assert.ok(c.points.every((p) => p.hp === p.maxHp))
  assert.equal(c.hull, c.maxHull)
  assert.ok(Math.abs(c.fieldRadiusSq(q.p) - 1) < 0.065)
  assert.ok(b.recorder.energy[0] > 0 && b.recorder.siege[0] === 0)
})

test('interior shots hit metal, systems and generators through a live shell and can fly out', () => {
  const b = new Battle(4),
    c = b.enemy,
    p = b.player
  function fire(x: number, z: number, up: boolean, target: Hardpoint | null) {
    const origin = c.toWorld(new Vector3(x, 506, z), new Vector3())
    assert.ok(c.inside(origin))
    const q = b.ordnance.allocate(
      p,
      0,
      'laser',
      origin,
      new Vector3(0, up ? 1 : -1, 0),
      1200,
      900,
      1,
      target,
    )!
    steps(80, () => b.combat.tick(STEP))
    assert.ok(!q.active)
    assert.equal(c.shield, c.maxShield)
  }
  const t = c.find('shield')!,
    battery = c.find('battery')!
  fire(t.local.x, t.local.z, true, t)
  assert.equal(c.hull, c.maxHull)
  fire(0, -2050, false, t)
  assert.ok(c.hull < c.maxHull)
  assert.equal(t.hp, t.maxHp)
  fire(battery.local.x, battery.local.z, false, battery)
  assert.ok(battery.hp < battery.maxHp)
  fire(t.local.x, t.local.z, false, t)
  assert.ok(t.hp < t.maxHp)
  assert.ok(b.recorder.siege[0] > 0 && b.recorder.energy[0] === 0)
})

test('equal shares at 2, 3 or 4 emitters apply to current energy and exact 30s restart capacity', () => {
  for (const level of [2, 3, 4] as const) {
    const b = new Battle(level)
    const c = b.enemy,
      start = c.maxShield,
      count = c.generators
    assert.equal(count, level === 2 ? 2 : level === 3 ? 4 : 3)
    b.damageShield(c, start * 0.25, b.player, 'missile', c.find('shield')!.p)
    breakMount(b, c.find('shield')!)
    assert.equal(c.shield, c.capacity * 0.75)
    assert.equal(c.capacity, (start * (count - 1)) / count)
    b.damageShield(c, 1e8, b.player, 'missile', c.p)
    assert.equal(c.shield, 0)
    assert.equal(c.recharge, FIELD_RESET)
    assert.ok(!c.restart(12))
    b.encounter.tick(13)
    assert.equal(c.shield, 0, 'carrier link cannot defeat the restart interlock')
    if (count > 2) breakMount(b, c.find('shield')!)
    const next = c.capacity
    assert.ok(next > 0 && next <= c.maxShield / 2)
    b.damageCapital(c, null, 50, b.player, 'laser', c.p)
    steps(18 / STEP - 1, () => assert.ok(!c.restart(STEP)))
    assert.equal(c.shield, 0)
    assert.ok(c.restart(STEP))
    assert.equal(c.shield, next)
    assert.equal(c.recharge, 0)
    b.damageShield(c, next, b.player, 'laser', c.p)
    while (c.live('shield')) breakMount(b, c.find('shield')!)
    assert.equal(c.capacity, 0)
    assert.equal(c.recharge, 0)
    assert.ok(!c.restart(200))
    assert.equal(c.shield, 0)
  }
})

test('field energy alone can force the first jump and no enemy, elite or rebuild launches afterward', () => {
  const g = new Battle(1)
  const c = g.enemy
  g.damageShield(c, c.maxShield, g.player, 'ion', c.p)
  assert.equal(c.live('shield'), 3)
  assert.equal(g.phase, 'warp')
  steps(Math.ceil(JUMP_TIME / STEP) + 2, () => g.tick())
  assert.ok(c.jumped && !c.active && g.enemy.kind === 'corvette')
  assert.ok(!g.roster.hasBay(1))
  for (const u of g.roster.teams[1]) g.roster.lose(u)
  const waves = g.cover.deployed
  steps(200, () => {
    g.time += 1
    g.roster.tick(1)
    g.cover.tick()
    g.roster.check()
  })
  assert.equal(g.cover.deployed, waves)
  assert.equal(g.roster.slots(1, false), 0)
  assert.equal(g.roster.launches[1], 0)
  assert.ok(g.cover.dominance)
  assert.ok(g.cover.volleys > 0)
})

test('hangars are physical spawn points and their loss cancels queued replacements and heavy refits', () => {
  for (const level of [2, 3, 4] as const) {
    const b = new Battle(level)
    const squad = b.roster.teams[1]
    const [first, last] = b.roster.bays[1]
    breakMount(b, first)
    for (const u of squad) b.roster.lose(u)
    b.roster.tick(16)
    b.roster.check()
    assert.equal(b.roster.slots(1, false), 20)
    for (const u of squad) {
      assert.equal(u.home, last.cap)
      assert.ok(u.p.distanceTo(last.p) < 320)
      assert.ok(last.cap.surface(u.p) > u.radius, last.cap.name + ' launch clearance')
    }
    for (const u of squad) b.roster.lose(u)
    breakMount(b, last)
    const count = b.roster.launches[1]
    steps(REBUILD + 2, () => b.roster.tick(1))
    b.roster.check()
    assert.equal(b.roster.launches[1], count)
    assert.equal(b.roster.slots(1, false), 0)
    assert.equal(b.roster.count(1, 'gunship'), 0)
    assert.equal(b.roster.available('gunship', 1), false)
    assert.equal(b.roster.delay(1), Infinity)
  }
})

test('capital drift, angular lead and speed follow the number of working engines', () => {
  const b = new Battle(4)
  for (const c of b.caps) {
    b.fleet.update(c, STEP)
    const speed = c.v.length(),
      turn = c.spin
    assert.ok(speed > 2 && speed < 24)
    const before = c.p.clone()
    breakMount(b, c.find('engine')!)
    b.fleet.update(c, STEP)
    assert.ok(c.v.length() > 0.25 * speed && c.v.length() < 0.78 * speed)
    if (turn) assert.ok(c.spin > 0 && c.spin < turn)
    while (c.live('engine')) breakMount(b, c.find('engine')!)
    const yaw = c.yaw,
      hull = c.hull
    b.fleet.update(c, STEP)
    assert.equal(c.yaw, yaw)
    assert.ok(c.v.length() > 0 && c.v.length() < 0.05 * speed)
    assert.ok(c.hull < hull && !c.p.equals(before))
    assert.ok(c.points.every((p) => p.v.equals(c.v)))
  }
})

test('the picket can be disabled before the jump and keeps its damage when the reactor unlocks', () => {
  const b = new Battle(1),
    [, d, c] = b.caps,
    p = b.player
  const generator = c.find('shield')!,
    core = c.find('core')!,
    battery = c.find('battery')!
  assert.equal(b.enemy, d)
  assert.equal(c.broadside, Infinity)
  assert.ok(c.holding && !core.vulnerable && generator.vulnerable && battery.vulnerable)
  const start = generator.p.clone().add(new Vector3(0, 661, 0))
  assert.ok(!c.inside(start))
  const q = b.ordnance.allocate(p, 0, 'laser', start, new Vector3(0, -1, 0), 835, 278, 1, generator)!
  const expected = fieldHit(q)
  steps(55, () => b.combat.tick(STEP))
  assert.equal(c.shield, c.maxShield - expected)
  assert.equal(generator.hp, generator.maxHp)
  const inside = generator.p.clone().add(new Vector3(0, 96, 0))
  assert.ok(c.inside(inside))
  b.ordnance.allocate(p, 0, 'laser', inside, new Vector3(0, -1, 0), 835, 278, 1, generator)
  steps(14, () => b.combat.tick(STEP))
  assert.equal(c.shield, c.maxShield - expected)
  assert.ok(generator.hp < generator.maxHp && c.hull < c.maxHull)
  for (const point of c.points) if (point.required) breakMount(b, point)
  assert.ok(c.holding && c.active && !core.vulnerable && !c.coreOpen)
  assert.equal(b.objective?.cap, d)
  b.damageCapital(c, core, 1e9, p, 'bomb', core.p)
  assert.ok(c.active && c.hull > 0 && core.hp === core.maxHp)
  const hull = c.hull
  b.damageShield(d, d.shield, p, 'laser', d.p)
  assert.equal(b.phase, 'warp')
  steps(Math.ceil(JUMP_TIME / STEP) + 1, () => b.tick())
  assert.ok(!c.holding && !d.active && c.active && core.vulnerable && c.coreOpen)
  assert.equal(c.live('engine'), 0)
  assert.ok(c.hull <= hull && c.hull > 0)
  assert.equal(c.broadside, Infinity)
  assert.equal(c.shield, 0)
  assert.equal(b.player.target, core)
  breakMount(b, core)
  assert.equal(b.phase, 'finale')
})
