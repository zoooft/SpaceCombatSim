import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { Battle, JUMP_TIME, END_TIME } from '../src/game/battle'
import { flightTime, lead, sphereCast } from '../src/game/aim'
import { type Level, classes, levels, ships, REBUILD, RESPAWN, STEP } from '../src/game/data'
import { Profile, newCampaign, available, invest } from '../src/game/profile'
import { Pilot } from './pilot'

function advance(b: Battle, seconds: number) {
  for (let i = 0; i < Math.ceil(seconds / STEP); i++) b.tick()
}

test('lead time is an inertial intercept, including oblique and degenerate cases', () => {
  const o = new Vector3(),
    v = new Vector3()
  const target = new Battle(1).units[21]
  target.p.set(880, -175, -725)
  for (const kind of classes)
    for (const vy of [-360, 0, 280]) {
      const speed = ships[kind].shot
      target.v.set(-82, vy, 44)
      const t = flightTime(o, target.p, target.v, speed)
      lead(o, target, speed, v)
      assert.ok(t > 0 && Math.abs(o.distanceTo(v) - speed * t) < 1e-6)
      assert.ok(target.p.clone().addScaledVector(target.v, t).distanceTo(v) < 1e-6)
    }
  target.p.set(10, 0, 0)
  assert.equal(flightTime(o, target.p, v.set(20, 0, 0), 10), Infinity)
  assert.equal(flightTime(o, target.p, v.set(-10, 0, 0), 10), 0.5)
  assert.equal(sphereCast(o, new Vector3(50, 0, 0), target.p, 2), 0.16)
})

test('manual roll, brake, boost, cinematic shield collapse, withdrawal and corvette victory', () => {
  const b = new Battle(1)
  const [atlas, dread, corvette] = b.caps
  assert.equal(b.player.target?.type, 'system')
  assert.ok(atlas.active && corvette.warded && dread.active)
  b.inputs.boost = true
  b.inputs.roll = 1
  advance(b, 0.35)
  assert.ok(b.player.boost < 1 && b.player.v.length() > 200 && Math.abs(b.player.right.y) > 0.1)
  b.inputs.clear()
  b.inputs.brake = true
  b.inputs.yaw = 1
  advance(b, 0.48)
  assert.ok(b.player.v.length() < 185)
  assert.equal(b.roster.available('gunship', 0), false)
  for (const t of dread.points)
    if (t.system === 'shield') b.damageCapital(dread, t, 5000, b.player, 'laser', t.p)
  assert.equal(b.phase, 'warp')
  assert.equal(dread.shield, 0)
  assert.equal(dread.jumped, false)
  advance(b, JUMP_TIME + 0.15)
  assert.equal(b.phase, 'combat')
  assert.ok(!dread.active && dread.jumped && !dread.visible && !corvette.warded)
  assert.equal(b.enemy, corvette)
  assert.ok(corvette.broadside > 10 && corvette.broadside <= 10.5)
  for (const t of corvette.points) if (t.required) b.damageCapital(corvette, t, 5000, b.player, 'laser', t.p)
  assert.equal(corvette.broadside, Infinity)
  const core = corvette.find('core')!
  assert.ok(core.vulnerable)
  b.damageCapital(corvette, core, 5000, b.player, 'laser', core.p)
  advance(b, END_TIME + 0.1)
  assert.equal(b.phase, 'won')
  assert.equal(b.progress.unlocked, 2)
})

test('a standard ship can visit the actual open Atlas bay and relaunch repaired', () => {
  const b = new Battle(2)
  b.player.ttl = 5
  b.player.p.copy(b.atlas.bay).add(new Vector3(0, 0, -30))
  b.player.hp = 12
  b.player.ammo = 0
  b.tick()
  assert.ok(b.inHangar)
  assert.ok(b.launch('strike'))
  assert.equal(b.player.hp, ships.strike.hull)
  assert.equal(b.player.ammo, ships.strike.payload)
  assert.ok(!b.launch('gunship'))
})

test('free between-sortie respec, prerequisites, save persistence and isolated developer selection', () => {
  const storage = new Map<string, string>()
  const stub = {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => storage.set(k, v),
  }
  const p = new Profile(stub)
  p.progress.earned = 5
  assert.equal(invest(p.progress, 'swarm'), false)
  assert.ok(invest(p.progress, 'cascade') && invest(p.progress, 'swarm'))
  assert.equal(available(p.progress), 1)
  p.settings.volume = 0.37
  p.save()
  const q = new Profile(stub)
  assert.equal(q.settings.volume, 0.37)
  assert.deepEqual(q.progress.talents, ['cascade', 'swarm'])
  q.progress.talents = []
  assert.equal(available(q.progress), 5)
  q.toggleDev()
  assert.equal(q.progress.unlocked, 4)
  q.progress.cleared = true
  q.progress.earned = 107
  q.save()
  q.toggleDev()
  assert.equal(q.progress.earned, 5)
  assert.equal(q.progress.unlocked, 1)
  assert.ok(!new Profile(stub).progress.cleared)
})

test('enemy and player gunships consume three slots, rebuild independently, and never double allocate', () => {
  const b = new Battle(2, 'gunship')
  const r = b.roster
  for (const s of [0, 1] as const) {
    assert.equal(r.count(s, 'gunship'), 1)
    assert.equal(r.slots(s, false), 20)
    assert.equal(r.teams[s].filter((u) => u.alive).length, 18)
    assert.ok(!r.available('gunship', s))
    const u = r.teams[s][0]
    u.invuln = 0
    b.hurtUnit(u, 1e5, null, u.p, 'laser')
    assert.equal(r.rebuild[s], REBUILD)
    assert.equal(r.count(s, 'gunship'), 0)
    assert.equal(r.slots(s), 20)
    r.check()
  }
  for (let i = 0; i < (RESPAWN + 1) * 60; i++) r.tick(STEP)
  assert.equal(b.launch('gunship'), false)
  assert.equal(b.launch('interceptor'), true)
  for (let s = 0; s <= 1; s++) assert.equal(r.slots(s as 0 | 1, false), 20)
  assert.ok(r.rebuild[0] > RESPAWN * 10)
  for (let i = 0; i < (REBUILD - RESPAWN) * 60; i++) {
    r.tick(STEP)
    r.check()
  }
  assert.equal(r.count(1, 'gunship'), 1)
  assert.equal(r.rebuild[0], 0)
  assert.ok(b.dock())
  assert.ok(b.launch('gunship'))
  assert.equal(r.slots(0, false), 20)
  assert.equal(r.count(0, 'gunship'), 1)
})

test('support pulse saves allies, stabilizes Atlas, buffs weapons and destroys a live guided missile', () => {
  const b = new Battle(2, 'gunship')
  const p = b.player,
    a = b.units[1],
    e = b.units[22]
  a.p.copy(p.p).x += 85
  a.hp = 15
  a.shield = 0
  a.ammo = 0
  b.atlas.hull -= 1000
  b.combat.special(p, false)
  assert.ok(a.hp > 15 && a.shield > 0 && b.atlas.hull > b.atlas.maxHull - 1000)
  assert.ok(b.record.saves >= 1 && p.specialCd > 0)
  b.combat.special(p, true)
  assert.ok(a.overdrive > 0 && a.ammo === a.spec.payload && p.pulseCd > 0)
  e.p.copy(p.p).z -= 219
  b.combat.secondary(e, a)
  const incoming = b.ordnance.active.find((q) => q.target === a)!
  assert.ok(incoming.tracking)
  assert.ok(b.combat.screen(p, 327))
  assert.equal(incoming.life, 0)
  b.combat.tick(STEP)
  assert.equal(incoming.active, false)
})

test('disabled enemy hangars delay wave regeneration and engines stop capital heading', () => {
  const b = new Battle(2)
  const c = b.enemy
  const prev = b.roster.delay(1)
  for (const s of ['shield', 'hangar', 'engine'])
    for (const p of c.points) if (p.system === s) b.damageCapital(c, p, 1e5, b.player, 'laser', p.p)
  assert.ok(b.roster.delay(1) > prev)
  const yaw = c.yaw,
    hull = c.hull
  advance(b, 1)
  assert.equal(c.yaw, yaw)
  assert.ok(c.hull < hull)
})

test('a fleet loss has a definitive ending and never unlocks the next mission', () => {
  const b = new Battle(1)
  b.bleed(b.atlas, 1e5)
  advance(b, END_TIME + 0.1)
  assert.equal(b.phase, 'lost')
  assert.equal(b.progress.unlocked, 1)
})

function play(level: Level, ship: (typeof classes)[number], profile = newCampaign()) {
  const pilot = new Pilot(ship)
  const b = new Battle(level, ship, profile)
  const historic = new Set<string>()
  let maxTails = 0
  let liveEnemy = 0
  for (let i = 0; i < 60 * 300 && b.live; i++) {
    pilot.fly(b)
    b.tick()
    historic.add(b.phase)
    if (i % 3 === 0) {
      b.roster.check()
      maxTails = Math.max(maxTails, b.ai.assigned(b.player))
      liveEnemy = Math.max(liveEnemy, b.roster.slots(1, false))
      assert.ok(b.player.p.toArray().every(Number.isFinite))
    }
  }
  assert.ok(maxTails <= b.ai.limit)
  assert.equal(liveEnemy, 20)
  assert.equal(b.phase, 'won', level + ' ' + ship + ' ' + b.primary)
  assert.ok(b.record.systems >= 1)
  if (level === 1) assert.ok(historic.has('warp') && b.caps[1].jumped)
  if (level === 4) assert.ok(!historic.has('warp') && !b.caps[1].jumped && b.caps[1].coreOpen)
  return b
}

test('complete four-stage save through flight and weapons only, no damage or phase overrides', () => {
  const p = newCampaign()
  for (const level of levels) {
    assert.equal(p.unlocked, level)
    const b = play(level, (['strike', 'gunship', 'bomber', 'interceptor'] as const)[level - 1], p)
    assert.ok(b.record.carrier > 0)
    assert.equal(p.cleared, level === 4)
  }
  assert.equal(Object.keys(p.results).length, 4)
})

test('all 15 allowed airframe and mission combinations can finish with flight controls alone', () => {
  for (const l of levels)
    for (const kind of classes) {
      if (l === 1 && kind === 'gunship') continue
      play(l, kind)
    }
})

test('losing a fighter drops homing progress and hands off to a clear forward target only with assistance', () => {
  for (const assist of [true, false]) {
    const b = new Battle(1)
    b.settings.aimAssist = assist
    const p = b.player
    const [lost, near, flank] = b.roster.teams[1]
    for (const u of b.roster.teams[1]) u.p.copy(p.p).addScaledVector(p.dir, -100)
    lost.p.copy(p.p).addScaledVector(p.dir, 144)
    near.p.copy(p.p).addScaledVector(p.dir, 403)
    flank.p.copy(p.p).addScaledVector(p.dir, 130).addScaledVector(p.right, 59)
    b.flight.target(lost)
    p.lock = 1
    lost.invuln = 0
    b.hurtUnit(lost, 1e4, p, p.p, 'laser')
    assert.equal(p.lock, 0)
    assert.ok(assist ? p.target === near : p.target === null)
    if (assist) {
      near.invuln = 0
      flank.p.copy(p.p).addScaledVector(p.dir, -42)
      b.hurtUnit(near, 1e4, p, p.p, 'laser')
      assert.ok(p.target === b.objective)
    }
  }
})

test('rapid reticle taps cycle a group but a new sightline starts a fresh search', () => {
  const b = new Battle(1)
  const p = b.player
  const [a, cross, far] = b.roster.teams[1]
  for (const u of b.roster.teams[1]) u.p.copy(p.p).addScaledVector(p.dir, -100)
  a.p.copy(p.p).addScaledVector(p.dir, 124)
  far.p.copy(p.p).addScaledVector(p.dir, 241)
  cross.p.copy(p.p).addScaledVector(p.right, 83)
  b.flight.select('reticle')
  assert.equal(p.target?.id, a.id)
  b.flight.select('reticle')
  assert.equal(p.target?.id, far.id)
  p.aimAt(cross.p.x, cross.p.y, cross.p.z)
  b.flight.select('reticle')
  assert.equal(p.target?.id, cross.id)
})

test('an optional assault on the Warden continues until its own exposed core goes down', () => {
  const b = new Battle(4),
    escort = b.caps[2],
    flag = b.caps[1]
  b.flight.target(escort.find('shield'))
  for (const system of ['shield', 'battery', 'core']) {
    const t = b.player.target
    assert.ok(t?.type === 'system' && t.cap === escort && t.system === system)
    b.damageCapital(escort, t, 1e4, b.player, 'laser', t.p)
  }
  assert.equal(escort.active, false)
  const next = b.player.target
  assert.ok(next?.type === 'system' && next.cap === flag)
  assert.equal(b.phase, 'combat')
})
