import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { Battle } from '../src/game/battle'
import { STEP, classes, levels, type ShipClass, ships } from '../src/game/data'
import { BombPath, BOMB_RANGE } from '../src/game/bombs'
import { silent, type Effect } from '../src/game/actors'
import { breakMount } from './fixtures'
import { CHARGE } from '../src/game/fleet'

test('all four ships retain positive forward thrust with zero throttle, full brake and a sustained turn', () => {
  for (const kind of classes) {
    const b = new Battle(3, kind),
      p = b.player
    p.p.set(0, 4200, 0)
    p.aimAt(0, 4200, -100)
    b.inputs.power = -1
    for (let i = 0; i < 240; i++) b.flight.tick(STEP)
    const coast = p.v.dot(p.dir)
    assert.equal(p.throttle, 0)
    assert.ok(coast > 0.31 * p.spec.speed && coast < 0.33 * p.spec.speed)
    b.inputs.brake = true
    for (let i = 0; i < 240; i++) b.flight.tick(STEP)
    assert.ok(p.v.dot(p.dir) < coast && p.v.dot(p.dir) > p.spec.speed * 0.18)
    b.inputs.yaw = 1
    for (let i = 0; i < 480; i++) {
      b.flight.tick(STEP)
      assert.ok(p.v.dot(p.dir) >= p.spec.speed * 0.139)
    }
  }
  assert.ok(ships.interceptor.speed > ships.strike.speed && ships.strike.speed > ships.bomber.speed)
})

test('tapping boost cannot bypass recovery, and cruise saves fuel until weapons engage', () => {
  for (const kind of classes) {
    const b = new Battle(3, kind),
      p = b.player
    p.p.set(0, 4200, 0)
    p.aimAt(0, 4200, -100)
    p.v.copy(p.dir).multiplyScalar(p.spec.speed)
    p.throttle = 1
    const fly = (ticks: number) => {
      for (let i = 0; i < ticks; i++) {
        b.time += STEP
        b.tickCount++
        b.flight.tick(STEP)
      }
    }
    // Holding a trigger prevents cruise even in open space.
    b.inputs.fire = b.inputs.boost = true
    fly(240)
    assert.ok(p.boosting && p.boost > 0 && p.boost < 0.02)
    assert.ok(Math.abs(p.v.length() - p.spec.boost) < 0.1)
    fly(4)
    assert.ok(!p.boosting && b.flight.recovering && p.boost === 0)

    // Tapping boost does not bypass depletion or indefinitely postpone recovery.
    for (let i = 0; i < 175; i++) {
      b.inputs.boost = i % 2 === 0
      fly(1)
      assert.ok(!p.boosting && b.flight.recovering)
    }
    b.inputs.boost = true
    fly(12)
    assert.ok(p.boosting && !b.flight.recovering)
    assert.ok(p.boost > 0.22 && p.boost < 0.27)

    // A long crossing is cheaper, but firing brings combat fuel use back.
    p.boost = 1
    b.inputs.fire = false
    fly(300)
    assert.ok(p.boosting && p.boost > 0.6 && p.cruise === 1)
    assert.ok(p.v.length() > 1.25 * p.spec.boost)
    b.inputs.secondary = true
    const reserve = p.boost
    fly(60)
    assert.ok(p.cruise < 0.01 && reserve - p.boost > 0.2)
    assert.ok(Math.abs(p.v.length() - p.spec.boost) < 1)
  }
})

test('a timed hard turn can defeat a live missile without a roll, and boost widens that window', () => {
  function chase(level: 1 | 2 | 3 | 4, when: number, turn: boolean, afterburn: boolean) {
    const b = new Battle(level, 'strike'),
      p = b.player,
      e = b.units[22]
    p.invuln = 0
    p.throttle = 1
    p.p.set(0, 3000, 480)
    p.v.set(0, 0, -p.spec.speed)
    p.aimAt(0, 3000, -1000)
    e.p.set(0, 3000, 1120)
    e.aimAt(p.p.x, p.p.y, p.p.z)
    b.combat.secondary(e, p)
    let active = false
    for (let i = 0; i < 400 && b.ordnance.active.length; i++) {
      b.tickCount++
      b.time += STEP
      b.flight.warn(STEP)
      if (b.flight.eta < when) active = true
      b.inputs.yaw = active && turn ? 1 : 0
      b.inputs.boost = active && afterburn
      b.flight.tick(STEP)
      b.combat.tick(STEP)
    }
    assert.ok(active)
    assert.equal(b.ordnance.active.length, 0)
    assert.equal(p.evadeCd, 0)
    assert.equal(b.recorder.shaken, 0)
    assert.equal(p.invuln, 0)
    if (p.shield === p.maxShield) assert.equal(b.recorder.outflown, 1)
    return p.shield
  }
  for (const level of levels) {
    assert.equal(chase(level, 0.85, true, false), ships.strike.shield)
    assert.equal(chase(level, 0.56, true, true), ships.strike.shield)
    assert.ok(chase(level, 0.56, true, false) < 28)
    assert.ok(chase(level, 0.85, false, true) < 28)
    assert.ok(chase(level, 1.4, false, false) < 28)
  }
})

test('a gated release requires an uninterrupted close lock on a real mount', () => {
  const b = new Battle(4, 'bomber'),
    p = b.player,
    target = b.enemy.find('shield')!
  p.p.copy(target.p)
  p.p.y += BOMB_RANGE + 180
  p.p.z += 53
  p.aimAt(target.p.x, target.p.y, target.p.z)
  p.v.copy(p.dir).multiplyScalar(35)
  p.throttle = 0
  b.flight.target(target)
  for (let i = 0; i < 100; i++) b.flight.tick(STEP)
  assert.equal(p.lock, 0)
  p.p.y -= 488
  for (let i = 0; i < 90; i++) b.flight.tick(STEP)
  assert.ok(p.lock < 1 && p.lock > 0.95)
  assert.equal(b.flight.bombs.target, null)
  for (let i = 0; i < 2; i++) b.flight.tick(STEP)
  assert.equal(p.lock, 1)
  assert.equal(b.flight.bombs.target, target)
  const enemy = b.units[21]
  enemy.p.copy(p.p).addScaledVector(p.dir, 510)
  b.flight.target(enemy)
  for (let i = 0; i < 108; i++) b.flight.tick(STEP)
  assert.equal(p.lock, 0)
})

test('free bombs inherit drift and arc under the ship. Sight, analytic drop and integrator agree', () => {
  for (const bank of [0, -0.7, Math.PI]) {
    const b = new Battle(1, 'bomber'),
      p = b.player
    p.p.set(0, 4600, 0)
    p.aimAt(0, 4600, -10)
    p.v.set(59, 0, -72)
    p.bank = bank
    const path = new BombPath().solve(p, null)
    b.flight.bombs.update(p, null, b.caps, STEP)
    const down = path.acceleration.clone().normalize()
    b.combat.secondary(p)
    const q = b.ordnance.active[0]
    assert.ok(q.ballistic && !q.guided && !q.tracking)
    assert.ok(q.p.clone().sub(p.p).dot(down) > 2.5)
    assert.ok(q.v.x > 30)
    const expected = new Vector3()
    const v0 = q.v.clone()
    for (let i = 1; i <= 184; i++) {
      b.combat.tick(STEP)
      assert.ok(path.sample(i * STEP, expected).distanceTo(q.p) < 1e-6)
    }
    assert.ok(q.v.clone().sub(v0).dot(down) > 200)
    assert.ok(q.p.distanceTo(q.prev) > 1)
    const sight = b.flight.bombs
    assert.ok(sight.points[sight.count - 1].distanceTo(path.sample(path.life, expected)) < 0.001)
  }
})

test('locked bomb crosses its sightline on a curve and hits a moving generator without homing', () => {
  const b = new Battle(4, 'bomber'),
    p = b.player,
    c = b.enemy,
    gen = c.find('shield')!
  b.fleet.update(c, STEP)
  c.toWorld(new Vector3(0, 572, -2080), p.p)
  p.aimAt(gen.p.x, gen.p.y, gen.p.z)
  p.v.copy(p.dir).multiplyScalar(90)
  b.flight.target(gen)
  p.lock = 1
  const sight = b.flight.bombs
  sight.update(p, gen, b.caps, STEP)
  assert.equal(sight.hit.part, gen)
  const path = sight.path,
    half = path.time / 2
  const chord = path.origin.clone().lerp(gen.p.clone().addScaledVector(gen.v, path.time), 0.5)
  assert.ok(path.sample(half, new Vector3()).distanceTo(chord) > 25)
  b.combat.secondary(p)
  const q = b.ordnance.active[0]
  assert.ok(q.ballistic && q.guided && !q.guidance)
  const before = gen.hp,
    field = c.shield,
    loc = gen.p.clone()
  // Turning away cannot drag the already released payload around.
  p.aimAt(0, 2200, 950)
  p.lock = 0
  for (let i = 0; i < 201 && q.active; i++) {
    b.fleet.update(c, STEP)
    b.combat.tick(STEP)
  }
  assert.ok(!q.active && gen.hp < before - 500)
  assert.ok(gen.p.distanceTo(loc) > 5)
  assert.equal(c.shield, field)
  assert.ok(Math.abs(sight.time - q.age) < 0.08)
})

test('cluster bomblets fan out on independent curved trajectories and pooled cannon rounds reset acceleration', () => {
  const b = new Battle(2, 'bomber')
  b.combat.special(b.player, false)
  const swarm = b.ordnance.active
  assert.equal(swarm.length, 11)
  assert.ok(swarm.every((q) => q.mode === 'cluster' && q.ballistic && !q.tracking))
  for (let i = 0; i < 30; i++) b.combat.tick(STEP)
  assert.ok(swarm[0].p.distanceTo(swarm[10].p) > 40)
  for (let i = 0; i < 1100; i++) {
    while (swarm.length) b.ordnance.release(0)
    b.combat.cannon(b.player)
    assert.ok(swarm.every((q) => !q.ballistic && q.acceleration.lengthSq() === 0))
  }
})

test('charged main batteries exchange visible, damaging fire and destroying a mount cancels its shot', () => {
  let calls = 0
  const beams: number[] = []
  const b = new Battle(4, 'strike', undefined, undefined, {
    ...silent,
    call(line) {
      if (line === 'beam') calls++
    },
    fx(type: Effect, _p, _scale, team, end) {
      if (type === 'beam' && end) beams.push((team ? b.atlas : b.enemy).fieldRadiusSq(end))
    },
  })
  const enemy = b.enemy,
    gun = enemy.find('battery')!
  b.time = 12
  gun.timer = CHARGE + STEP
  const hp = b.atlas.shield
  for (let i = 0; i < 20; i++) b.fleet.update(enemy, STEP)
  assert.ok(gun.charge > 0 && calls === 1)
  assert.equal(b.atlas.shield, hp)
  breakMount(b, gun)
  for (let i = 0; i < 210; i++) b.fleet.update(enemy, STEP)
  assert.equal(b.atlas.shield, hp)
  assert.equal(gun.charge, 0)
  for (let i = 0; i < 60 * 30; i++) {
    b.time += STEP
    b.fleet.update(enemy, STEP)
    b.fleet.update(b.atlas, STEP)
  }
  assert.ok(b.atlas.shield < hp && enemy.shield < enemy.maxShield)
  assert.ok(b.fleet.shots.every((n) => n >= 2))
  assert.equal(beams.length, b.fleet.shots[0] + b.fleet.shots[1])
  assert.ok(beams.every((radius) => Math.abs(radius - 1) < 1e-8))
})

test('flak tracks a close pilot in the correct hemisphere and falls silent after targeted destruction', () => {
  function run(kind: ShipClass, clear: boolean, underside: boolean) {
    const g = new Battle(2, kind)
    const c = g.caps[1],
      p = g.player,
      gun = c.points.find((t) => t.system === 'defense' && t.ventral === underside)!
    p.invuln = 0
    p.p.copy(gun.p)
    p.p.y += underside ? -425 : 425
    p.v.set(0, 0, 0)
    g.time = 12
    gun.timer = 0
    g.ai.defense(gun)
    assert.equal(gun.trackingGen, p.gen)
    assert.equal(gun.burst, 3)
    assert.equal(g.ai.flakShots, 0)
    if (clear) breakMount(g, gun)
    for (let n = 0; n < 110; n++) {
      g.time += STEP
      g.fleet.update(c, STEP)
      g.combat.tick(STEP)
    }
    assert.ok(g.ai.flakOnPilot <= 2)
    if (clear) assert.equal(gun.burst, 0)
    return p.maxShield - p.shield
  }
  for (const belly of [false, true]) {
    const live = run('bomber', false, belly),
      cleared = run('bomber', true, belly)
    assert.ok(live > 10 && cleared < live)
  }
})

test('clearing each flak mount reduces damage on the same moving Bomber pass', (t) => {
  // Fly the line between the two mounts. Isolate one moving carrier and its
  // weapons so no dogfight, escort or support pulse can mask the difference.
  function sortie(ventral: boolean, removed: number, seed: number) {
    const b = new Battle(2, 'bomber', undefined, undefined, undefined, seed)
    const c = b.caps[1],
      pilot = b.player
    const pair = c.points.filter((m) => m.system === 'defense' && m.ventral === ventral)
    assert.equal(pair.length, 2)
    const middle = pair[0].p.clone().lerp(pair[1].p, 0.5)
    middle.y += ventral ? -185 : 185
    const direction = pair[1].p.clone().sub(pair[0].p).normalize()
    pilot.p.copy(middle).addScaledVector(direction, -9 * pilot.spec.speed)
    const origin = pilot.p.clone()
    pilot.aimAt(middle.x, middle.y, middle.z)
    pilot.v.copy(direction).multiplyScalar(pilot.spec.speed)
    pilot.throttle = 1
    pilot.invuln = 0
    b.time = 50
    for (let n = 0; n < removed; n++) breakMount(b, pair[n])

    let inside = 0,
      tracked = 0
    for (let frame = 0; frame < Math.round(18 / STEP); frame++) {
      b.tickCount++
      b.time += STEP
      b.fleet.update(c, STEP)
      pilot.snapshot()
      b.flight.tick(STEP)
      b.combat.tick(STEP)
      if (c.shield > 0 && c.inside(pilot.p)) inside += STEP
      tracked = Math.max(tracked, b.ai.flakOnPilot)
    }
    assert.ok(inside > 10 && pilot.alive)
    assert.ok(Math.abs(pilot.p.distanceTo(origin) - pilot.spec.speed * 18) < 0.1)
    assert.equal(tracked, 2 - removed)
    const damage = pilot.maxHp + pilot.maxShield - pilot.hp - pilot.shield
    assert.ok(Math.abs(damage - b.recorder.hits[2]) < 0.001)
    return { shots: b.ai.flakShots, damage }
  }

  for (const ventral of [false, true]) {
    const damage = [0, 0, 0]
    const seeds = [999, 18173, 49807, 1369]
    for (const seed of seeds) {
      const passes = [0, 1, 2].map((removed) => sortie(ventral, removed, seed))
      const [both, one, none] = passes
      assert.ok(both.shots > one.shots && one.shots > 0)
      assert.ok(both.damage > one.damage && one.damage > 0)
      assert.deepEqual(none, { shots: 0, damage: 0 })
      for (let i = 0; i < passes.length; i++) damage[i] += passes[i].damage
    }
    const side = ventral ? 'Ventral' : 'Dorsal'
    t.diagnostic(
      side +
        ' pass, mean damage with two, one and zero guns = ' +
        damage.map((x) => (x / seeds.length).toFixed(1)).join(', '),
    )
  }
})

test('reciprocal fire preserves both gun identities and reports only actual field or hardware loss', () => {
  const b = new Battle(4, 'strike'),
    enemy = b.enemy,
    atlas = b.atlas
  const allied = atlas.find('battery')!,
    hostile = enemy.find('battery')!
  const node = enemy.find('shield')!,
    deck = atlas.find('hangar')!
  b.time = 52
  enemy.shield = 3.75
  const before = node.hp
  b.fleet.strike(allied, enemy, node, 250, 14)
  b.fleet.strike(hostile, atlas, deck, 115, 12)
  assert.equal(enemy.gunnery.damage, 3.75)
  assert.equal(enemy.gunnery.field, true)
  assert.equal(enemy.gunnery.mount, null)
  assert.equal(enemy.gunnery.from, allied)
  assert.equal(enemy.gunnery.gun, hostile)
  assert.equal(enemy.gunnery.received, enemy.gunnery.fired)
  assert.equal(node.hp, before, 'last fractional shield must still protect the node')
  assert.equal(atlas.gunnery.from, hostile)
  assert.equal(atlas.gunnery.gun, allied)
  assert.equal(atlas.gunnery.field, true)
  b.time += STEP
  b.fleet.strike(allied, enemy, node, 250, 14)
  assert.equal(enemy.gunnery.field, false)
  assert.equal(enemy.gunnery.mount, node)
  assert.ok(node.hp < before)
  assert.equal(enemy.gunnery.damage, before - node.hp)
  assert.equal(atlas.gunnery.received, b.time - STEP)
})
test('cutting the firing gun or its bridge immediately invalidates the radio warning and countdown', () => {
  for (const interrupted of ['battery', 'bridge'] as const) {
    const b = new Battle(4, 'strike'),
      enemy = b.enemy
    b.time = 18
    const gun = enemy.find('battery')!
    gun.timer = 1.5
    b.fleet.update(enemy, STEP)
    assert.equal(b.fleet.warning, gun)
    assert.equal(enemy.nextBattery, gun)
    const other = enemy.points.find((p) => p.system === 'battery' && p !== gun)!
    breakMount(b, enemy.find(interrupted)!)
    assert.equal(b.fleet.warning, null)
    assert.equal(gun.charge, 0)
    assert.equal(enemy.gunnery.stopped, b.time)
    assert.equal(enemy.gunnery.canceled, gun)
    assert.equal(enemy.nextBattery, interrupted === 'battery' ? other : null)
    for (let i = 0; i < 122; i++) b.fleet.update(enemy, STEP)
    assert.equal(b.fleet.shots[1], 0)
  }
})
