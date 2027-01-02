import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { flightTime } from '../src/game/aim'
import { Battle } from '../src/game/battle'
import { BRACE_COOLDOWN, BRACE_DURATION, STEP, levels, ships, type ShipClass } from '../src/game/data'
import { penetration } from '../src/game/arsenal'
import { invest, newCampaign } from '../src/game/profile'
import { impactDamage } from '../src/game/collisions'
import { TALON_SLOTS } from '../src/game/airCover'
import { breakMount } from './fixtures'

test('a tail shot punishes straight-line escape with enough warning to dodge, in every sector', () => {
  for (const level of levels)
    for (const dodge of [false, true]) {
      const b = new Battle(level, 'strike')
      const p = b.player,
        e = b.roster.teams[1][2]
      p.invuln = 0
      p.throttle = 1
      p.p.set(0, 1280, 480)
      p.v.set(0, 0, -ships.strike.speed)
      p.aimAt(0, 1280, -1050)
      e.p.set(0, 1280, 1050)
      e.aimAt(p.p.x, p.p.y, p.p.z)
      b.combat.secondary(e, p)
      let seen = 0,
        evaded = false
      // Use real steering, warning and projectile code. Leave other ships
      // out of this lane so that point defense cannot mask a missed shot.
      for (let frame = 0; frame < 240; frame++) {
        b.tickCount++
        b.time += STEP
        b.flight.warn(STEP)
        if (b.flight.incoming) {
          assert.equal(b.flight.attacker, e)
          assert.ok(Number.isFinite(b.flight.eta))
          seen++
        }
        b.inputs.evade = dodge && !evaded && b.flight.eta < 0.75
        evaded ||= b.inputs.evade
        b.flight.tick(STEP)
        b.combat.tick(STEP)
      }
      assert.ok(seen >= 74, 'reaction time')
      assert.equal(evaded, dodge)
      if (dodge) assert.equal(p.shield, p.maxShield)
      else assert.ok(p.shield <= p.maxShield * 0.2)
    }
})

test('gunship trades roll and pursuit for lateral thrust, mass, and an active brace', () => {
  const b = new Battle(2, 'gunship'),
    p = b.player
  assert.ok(ships.gunship.speed < ships.bomber.speed && ships.bomber.speed < ships.strike.speed * 0.75)
  assert.ok(p.hp + p.shield > 5 * (ships.strike.hull + ships.strike.shield))
  p.invuln = 0
  const r = p.right.clone()
  b.inputs.evade = true
  b.inputs.roll = 1
  for (let i = 0; i < 55; i++) b.flight.tick(STEP)
  assert.equal(p.evadeTime, 0)
  assert.equal(p.roll, 0)
  assert.ok(p.v.dot(r) > 32)
  assert.equal(p.evadeCd, BRACE_COOLDOWN)
  assert.equal(p.brace, BRACE_DURATION)
  b.hurtUnit(p, 100, null, p.p, 'laser')
  assert.equal(p.shield, p.maxShield - 28)
  b.inputs.clear()
  for (let i = 0; i < 160; i++) b.tick()
  assert.equal(p.brace, 0)
  assert.ok(p.evadeCd > 9)
  const old = p.shield
  b.hurtUnit(p, 100, null, p.p, 'laser')
  assert.equal(p.shield, old - 100)
})

test('sweeps catch Atlas and Harbinger, give terrain warning and preserve tangential velocity', () => {
  assert.equal(impactDamage('strike', 7), 0)
  assert.ok(impactDamage('strike', 310) > 300)
  for (const index of [0, 1]) {
    const b = new Battle(1, 'strike'),
      c = b.caps[index],
      p = b.player
    p.invuln = 0
    c.toWorld(new Vector3(0, index ? -365 : -227, 0), p.p)
    p.v.set(0, 125, 0)
    const eta = b.collisions.terrain(p)
    assert.ok(eta > 0.75 && eta < 2)
    // A scrape alongside the keel must not convert lateral speed to impact damage.
    p.p.y += (eta - 0.012) * 125
    const across = new Vector3()
    c.toWorld(new Vector3(1, 0, 0), across)
    across.sub(c.p).normalize()
    p.v.addScaledVector(across, 94)
    p.evadeTime = 0.6
    p.invuln = 0.51
    b.collisions.move(p, STEP)
    assert.ok(p.v.y < 0 && Math.abs(p.v.dot(across) - 94) < 0.1)
    assert.ok(p.hp < p.maxHp && p.hp > p.maxHp * 0.7 && p.shield < p.maxShield)
    assert.ok(p.stagger > 0 && p.collisionCd > 0)
  }
})

test('opposed fighter crossings exchange impulses once, even for friendlies', () => {
  for (const team of [0, 1] as const) {
    const b = new Battle(1, 'strike')
    const a = b.player,
      d = b.roster.teams[team].find((u) => u.alive && !u.player && u.kind === 'strike')!
    for (const u of [a, d]) {
      const sign = u === a ? 1 : -1
      u.p.set(0, 2000, sign * 2)
      u.previous.set(0, 2000, sign * 16)
      u.v.set(0, 0, -sign * 148)
      u.invuln = 0
    }
    b.collisions.pairs()
    assert.ok(a.v.z > 0 && d.v.z < 0)
    assert.ok(a.hp < a.maxHp && d.hp < d.maxHp)
    assert.ok(a.p.distanceTo(d.p) >= (a.radius + d.radius) * 0.84)
    const after = a.hp
    b.collisions.pairs()
    assert.equal(a.hp, after)
  }
})

test('the air superiority frame barely scratches flagship armor and the multirole can hurt Sable', () => {
  const kinetic = penetration('interceptor', 'dreadnought', null, 'laser')
  assert.ok(kinetic > 0 && kinetic < 0.01)
  assert.ok(penetration('strike', 'corvette', null, 'laser') > 0.7)
  assert.ok(penetration('bomber', 'dreadnought', null, 'bomb') > 1)
  assert.ok(penetration('gunship', 'dreadnought', null, 'laser') < 0.4)
  const b = new Battle(1, 'bomber')
  const g = b.enemy.find('shield')!
  b.flight.target(g)
  b.player.lock = 1
  const start = g.hp
  b.combat.secondary(b.player)
  assert.ok(start > 5000)
  const maxVolley = b.ordnance.active.reduce(
    (sum, q) => sum + q.damage * penetration('bomber', 'dreadnought', g, q.mode),
    0,
  )
  assert.ok(maxVolley > 0 && maxVolley < start * 0.22)
})

test('a live attack pass preserves armor differences after collision and perk processing', () => {
  // Start with a clean sightline and a completed lock. Use normal gun
  // cadence, projectile flight, shield contact and damage attribution.
  function attack(kind: ShipClass, target: 1 | 2, weapon: 'guns' | 'guided' | 'split') {
    const save = newCampaign()
    if (weapon === 'split') {
      save.earned = 4
      assert.ok(invest(save, 'cascade') && invest(save, 'swarm'))
    }
    const battle = new Battle(4, kind, save)
    const generator = battle.caps[target].find('shield')!
    const p = battle.player
    p.p.copy(generator.p)
    // Start beneath the field on each ship, on a short closing pass.
    p.p.y += target === 1 ? 580 : 139
    p.p.z += target === 1 ? 180 : 39
    assert.ok(battle.caps[target].inside(p.p))
    p.aimAt(generator.p.x, generator.p.y, generator.p.z)
    p.v.set(0, 0, 0)
    p.throttle = 0
    battle.flight.target(generator)
    p.lock = 1
    for (let tick = 0; tick < 164; tick++) {
      battle.inputs.fire = weapon === 'guns' && tick < 60
      battle.inputs.secondary = weapon !== 'guns' && tick === 0
      battle.tick()
    }
    const personal = battle.recorder.siege[0]
    assert.equal(generator.seals, target === 1 ? 2 : 0)
    assert.ok(personal > 0 && generator.maxHp - generator.hp >= personal - 0.001)
    return personal / generator.maxHp
  }
  const light = attack('interceptor', 1, 'guns')
  const heavy = attack('gunship', 1, 'guns')
  assert.ok(light < 0.0003 && heavy > 10 * light && heavy < 0.004)
  // A single committed rocket should beat one second of the anti-fighter guns
  // at the same range. Neither shot can break a seal.
  const rocket = attack('gunship', 1, 'guided')
  assert.ok(rocket > heavy * 10 && rocket > 0.022 && rocket < 0.035)
  const fighter = attack('strike', 2, 'guns')
  assert.ok(fighter > 0.015 && fighter < 0.04)
  assert.ok(fighter > 4 * attack('strike', 1, 'guns'))
  const bomb = attack('bomber', 1, 'guided')
  const split = attack('bomber', 1, 'split')
  assert.ok(bomb > 0.083 && bomb < 0.104)
  assert.ok(split > 1.5 * bomb && split < 0.17)
})

test('only team siege hits can breach the Harbinger shield and reactor seals', () => {
  const b = new Battle(4, 'bomber'),
    c = b.caps[1]
  const bomber = b.roster.teams[0].find((u) => u.kind === 'bomber' && !u.player)!
  const exercise = (name: 'shield' | 'core', count: number) => {
    const g = c.find(name)!
    assert.ok(g.vulnerable)
    for (const mode of ['bomb', 'cluster', 'laser', 'turret'] as const)
      b.damageCapital(c, g, 1e8, b.player, mode, g.p)
    assert.equal(g.seals, count)
    assert.ok(g.sealed && g.hp > 0)
    b.damageCapital(c, g, 1e6, bomber, 'laser', g.p)
    assert.equal(g.seals, count)
    b.damageCapital(c, g, 23, bomber, 'bomb', g.p)
    assert.equal(g.seals, count - 1)
    assert.ok(!g.sealed)
    breakMount(b, g)
  }
  exercise('shield', 2)
  while (c.live('shield')) breakMount(b, c.find('shield')!)
  for (const p of c.points) if (p.system !== 'core' && p.required && p.alive) breakMount(b, p)
  exercise('core', 3)
  assert.equal(c.find('core'), null)
})

test('Talon uses existing slots. Manual kills call allied fire, automatic fire cannot farm it', () => {
  const b = new Battle(1, 'interceptor')
  b.time = 33
  b.cover.tick()
  assert.equal(b.cover.strength, 3)
  assert.equal(b.roster.slots(1), 20)
  b.flight.select('priority')
  const first = b.player.target
  assert.ok(first?.type === 'craft' && first.elite && first.ace && first.hp > 200)
  const bomber = b.roster.teams[0].find((x) => x.kind === 'bomber')!
  bomber.ammo = 0
  bomber.secondaryCd = 4.5
  for (const i of TALON_SLOTS) {
    const e = b.roster.teams[1][i]
    e.invuln = 0
    b.hurtUnit(e, 2000, b.player, e.p, e === first ? 'laser' : 'turret')
  }
  assert.equal(b.cover.strength, 0)
  assert.equal(b.cover.charge, 2)
  assert.equal(b.cover.downed, 1)
  assert.equal(b.cover.rallies, 1)
  assert.equal(bomber.ammo, bomber.spec.payload)
  assert.ok(bomber.secondaryCd < 0.5 && bomber.overdrive > 10)
  const shields = b.enemy.shield
  b.time += 1.5
  b.cover.tick()
  assert.equal(b.cover.volleys, 1)
  assert.equal(b.cover.charge, 0)
  assert.ok(b.enemy.shield < shields && b.cover.cooldown >= 16)
  b.roster.check()
})

test('a straight approach through the illuminated return lane clears the forward gun on every airframe', () => {
  for (const kind of ['interceptor', 'strike', 'bomber', 'gunship'] as const) {
    const b = new Battle(2, kind)
    const p = b.player
    p.p.copy(b.atlas.bay)
    p.p.z -= 284
    p.aimAt(b.atlas.bay.x, b.atlas.bay.y, b.atlas.bay.z)
    p.v.copy(p.dir).multiplyScalar(p.spec.speed)
    p.throttle = 1
    p.invuln = 0
    p.ttl = 15
    for (let j = 0; j < 270 && p.alive; j++) {
      assert.equal(b.collisions.terrain(p), Infinity)
      b.flight.tick(STEP)
      assert.equal(p.collisionCd, 0)
    }
    assert.ok(b.inHangar)
    assert.equal(b.record.deaths, 0)
  }
})

test('all five turret nests lead fast crossing fighters from the actual barrel even under bank', () => {
  for (const bomber of [true, false])
    for (const side of [-1, 1])
      for (const ahead of [-1, 1]) {
        const b = new Battle(2, bomber ? 'bomber' : 'gunship'),
          p = b.player
        const e = b.roster.teams[1].find((u) => u.alive)!
        p.p.set(531, 1993, 178)
        p.aimAt(63, 1327, -762)
        p.bank = 0.56
        const rot = new Vector3(0, 0, 1)
        e.p
          .set(224 * side, 4, -159 * ahead)
          .applyAxisAngle(rot, p.bank)
          .applyQuaternion(p.q)
          .add(p.p)
        e.v.set(114, 82, -91)
        b.combat.automated(p)
        if (bomber && ahead === 1) {
          assert.equal(b.ordnance.active.length, 0)
          continue
        }
        const which = bomber ? 0 : (side > 0 ? 0 : 2) + (ahead < 0 ? 1 : 0)
        const gun = b.combat.guns[which],
          shot = b.ordnance.active[0]
        assert.equal(shot.mode, 'turret')
        assert.equal(gun.gen, p.gen)
        const muzzle = gun.tip.clone().applyAxisAngle(rot, p.bank).applyQuaternion(p.q).add(p.p)
        assert.ok(shot.p.distanceTo(muzzle) < 1e-6)
        const t = flightTime(shot.p, e.p, e.v, shot.speed)
        const crossing = e.p.clone().addScaledVector(e.v, t)
        assert.ok(shot.p.clone().addScaledVector(shot.v, t).distanceTo(crossing) < 1e-5)
      }
})

test('a full salvo reserve can buy range, never a phantom bomber or a solo breach', () => {
  const g = new Battle(4, 'interceptor')
  const t = g.caps[1].find('shield')!
  g.flight.target(t)
  g.atlas.find('battery')!.hp = 0
  const bombers = g.roster.teams[0].filter((u) => u.alive && u.kind === 'bomber')
  for (const u of bombers) u.p.copy(t.p).addScalar(10000)
  // A relay can only reach armor while the external field is offline.
  g.damageShield(t.cap, t.cap.shield, g.player, 'ion', t.p)
  const old = t.hp
  for (let i = 0; i < 4; i++) g.cover.save()
  g.time = 3
  g.cover.tick()
  assert.equal(g.cover.charge, 4)
  assert.equal(g.cover.awaitingWing, true)
  assert.equal(t.hp, old)
  const shooter = bombers[0]
  shooter.p.copy(t.p).addScaledVector(g.player.right, 3610)
  g.time = 4
  g.cover.tick()
  assert.equal(g.cover.charge, 0)
  assert.equal(g.cover.relays, 1)
  assert.equal(t.seals, 1)
  assert.ok(t.hp < old)
  for (let i = 0; i < 2; i++) g.cover.save()
  g.time = 28
  g.cover.tick()
  assert.equal(g.cover.charge, 2)
  assert.equal(t.seals, 1)
  shooter.p.copy(t.p).addScaledVector(g.player.right, 2700)
  g.time = 29
  g.cover.tick()
  assert.equal(g.cover.charge, 0)
  assert.equal(g.cover.volleys, 2)
  assert.equal(t.seals, 0)
})

test('approach warning respects sloped bow panels, open trench and an off-axis run', () => {
  for (const s of [-1, 1]) {
    const b = new Battle(4, 'strike'),
      c = b.caps[1],
      p = b.player
    p.invuln = 0
    c.toWorld(new Vector3(s * 752, 13, -1550), p.p)
    c.toWorld(new Vector3(-s * 167, 0, 0), p.v).sub(c.p)
    const eta = b.collisions.terrain(p)
    assert.ok(eta > 0.48 && eta < 1.9, 'bow eta ' + eta)
    const before = p.v.clone()
    let elapsed = 0
    while (p.collisionCd <= 0 && elapsed < 2.2) {
      b.collisions.move(p, STEP)
      elapsed += STEP
    }
    assert.ok(Math.abs(elapsed - eta) < 0.045, 'predicted ' + eta + ' actual ' + elapsed)
    assert.ok(p.v.dot(before) < 0 && p.hp < p.maxHp)
    const v = c.toWorld(new Vector3(0, 0, 1), new Vector3()).sub(c.p)
    assert.ok(Math.abs(p.v.dot(v)) > 6, 'glance along the angled outer panel')
  }
  for (const kind of ['gunship', 'interceptor', 'bomber', 'strike'] as const) {
    const b = new Battle(3, kind),
      c = b.enemy,
      p = b.player
    c.coreOpen = true
    p.invuln = 0
    c.toWorld(new Vector3(0, 143, 500), p.p)
    c.toWorld(new Vector3(0, 0, -p.spec.boost), p.v).sub(c.p)
    for (let i = 0; i < Math.ceil(1150 / p.spec.boost / STEP); i++) {
      assert.equal(b.collisions.terrain(p), Infinity, kind + ' clear at ' + i)
      b.collisions.move(p, STEP)
    }
    assert.equal(p.hp, p.maxHp)
    c.toWorld(new Vector3(0, 143, 242), p.p)
    c.toWorld(new Vector3(90, 0, 0), p.v).sub(c.p)
    const eta = b.collisions.terrain(p)
    assert.ok(eta > 1 && eta < 1.2, kind + ' wall at ' + eta)
  }
})

test('bracing the gunship catches the station pulse without draining boost', () => {
  const g = new Battle(3, 'gunship')
  const c = g.enemy,
    p = g.player
  for (const pt of c.points) if (pt.system === 'shield') breakMount(g, pt)
  c.toWorld(new Vector3(0, 306, 522), p.p)
  p.ttl = 12
  p.invuln = 0
  g.inputs.evade = true
  g.flight.tick(STEP)
  assert.equal(p.brace, BRACE_DURATION)
  const e = g.encounter
  e.pulseTime = 0.1
  for (let frame = 0; frame < 90; frame++) {
    e.tick(STEP)
    p.brace -= STEP
  }
  assert.ok(e.radius > p.p.distanceTo(c.p))
  assert.equal(p.shield, p.maxShield)
  assert.equal(p.boost, 1)
})

test('battle history records actual loss and seal sources without changing campaign data', () => {
  const b = new Battle(1, 'strike'),
    p = b.player,
    c = b.caps[1],
    r = b.recorder
  const original = JSON.stringify(b.progress)
  const emitter = c.find('shield')!
  const crew = b.atlas.find('battery')!
  b.damageCapital(c, emitter, 910, p, 'laser', emitter.p)
  b.damageCapital(c, emitter, 690, crew, 'turret', emitter.p)
  const wing = b.roster.teams[0].find((a) => a.kind === 'bomber')!
  b.damageCapital(c, emitter, 200, wing, 'bomb', emitter.p)
  assert.deepEqual([...r.siege], [910, 78, 690])
  assert.equal(r.seals, 2)
  p.invuln = 0
  b.hurtUnit(p, 155, null, p.p, 'missile')
  assert.equal(r.hits[1], 155)
  assert.equal(r.breaks, 1)
  b.hurtUnit(p, 777, null, p.p, 'collision', c.name)
  assert.equal(r.hits[3], p.maxHp + p.maxShield - 155)
  assert.equal(r.finisher, 'Collision  ·  Harbinger')
  assert.equal(r.impacts, 1)
  assert.equal(JSON.stringify(b.progress), original)
  for (let i = 1; i < 3700; i++) {
    b.time = i
    r.sample(b)
  }
  assert.ok(r.count < r.time.length)
  for (let i = 1; i < r.count; i++) assert.ok(r.time[i] > r.time[i - 1])
  assert.equal(r.time[0], 0)
  assert.ok(r.time[r.count - 1] > 3690)
})
