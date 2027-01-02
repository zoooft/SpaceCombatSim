import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { Battle } from '../src/game/battle'
import {
  newCampaign,
  invest,
  equip,
  loadout,
  available,
  tree,
  Profile,
  previewCampaign,
} from '../src/game/profile'
import { type ShipClass, STEP } from '../src/game/data'
import type { Craft } from '../src/game/actors'

function build(branch: 0 | 1 | 2, ship: ShipClass, tier = 4) {
  const save = newCampaign()
  save.unlocked = 4
  save.earned = 19
  for (const perk of tree[branch].path.slice(0, tier)) assert.equal(invest(save, perk.id), true)
  if (tier === 4) assert.equal(available(save), 0)
  return new Battle(2, ship, save)
}
function launch(enemy: Craft, b: Battle, target = b.player) {
  const count = b.ordnance.active.length
  enemy.p.copy(target.p)
  enemy.p.z -= 196
  b.combat.secondary(enemy, target)
  const m = b.ordnance.active[count]
  assert.ok(m.tracking && m.team === 1)
  return m
}

test('Siege cascades between nearby systems, ruptures the hull, splits ordnance and fires every eighth lance', () => {
  const b = build(0, 'bomber')
  const c = b.caps[1],
    p = b.player
  const first = c.find('shield')!,
    other = c.points.find((h) => h.system === 'shield' && h !== first)!
  b.damageCapital(c, first, first.hp + 110, p, 'laser', first.p)
  const arcs = c.points.filter((h) => h.maxHp - h.hp === 330)
  assert.equal(arcs.length, 2)
  assert.ok(arcs.every((t) => t.p.distanceTo(first.p) < 1770))
  assert.ok(
    Math.abs(c.maxHull - c.hull - c.maxHull * 0.08 - 110 - first.maxHp * 0.24 - 2 * 330 * 0.74) < 0.01,
  )
  p.p.copy(other.p).add(new Vector3(0, 316, 139))
  p.aimAt(other.p.x, other.p.y, other.p.z)
  b.flight.target(other)
  p.lock = 1
  b.combat.secondary(p)
  const bombs = b.ordnance.active.filter((q) => q.mode === 'bomb')
  assert.equal(bombs.length, 3)
  assert.ok(bombs.every((q) => q.guided && q.tracking && q.target === other))
  for (let i = 0; i < 7; i++) b.combat.cannon(p)
  assert.equal(b.ordnance.active.filter((q) => q.mode === 'lance').length, 0)
  b.combat.cannon(p)
  const lances = b.ordnance.active.filter((q) => q.mode === 'lance')
  assert.equal(lances.length, 1)
  assert.equal(lances[0].damage, 410)
})

test('Ace skimming changes the live cooldown, and a fresh drift reloads only once in nine seconds', () => {
  const b = build(1, 'strike'),
    p = b.player,
    c = b.caps[1]
  c.toWorld(new Vector3(0, 137, -53), p.p)
  p.v.set(0, 0, -80)
  p.boost = 0.13
  b.inputs.fire = true
  b.tick()
  assert.ok(b.flight.skim)
  assert.ok(p.fireCd < p.spec.interval * 0.61)
  b.inputs.fire = false
  b.tick()
  assert.ok(p.boost > 0.138)
  p.ammo = 0
  b.inputs.brake = true
  b.tick()
  assert.equal(p.ammo, 2)
  assert.equal(p.overdrive, 3)
  b.inputs.brake = false
  b.tick()
  b.inputs.brake = true
  b.tick()
  assert.equal(p.ammo, 2)
  for (let i = 0; i < 550; i++) b.flight.tick(STEP)
  b.inputs.brake = false
  b.flight.tick(STEP)
  b.inputs.brake = true
  b.flight.tick(STEP)
  assert.equal(p.ammo, 4)
})

test('Ace evasion distinguishes early breaks, close reflections and old missiles from a previous life', () => {
  const b = build(1, 'interceptor'),
    p = b.player
  const enemy = b.roster.teams[1][3]
  const close = launch(enemy, b),
    far = launch(enemy, b),
    stale = launch(enemy, b)
  far.p.z -= 320
  stale.targetGen--
  const damage = close.damage
  b.inputs.evade = true
  b.flight.tick(STEP)
  assert.equal(close.owner, p)
  assert.equal(close.team, 0)
  assert.equal(close.target, enemy)
  assert.equal(close.damage, 3 * damage)
  assert.equal(far.tracking, false)
  assert.equal(stale.team, 1)
  p.evadeTime = p.invuln = 0
  b.hurtUnit(p, 5000, enemy, enemy.p, 'laser')
  assert.equal(p.hp, p.maxHp * 0.5)
  assert.equal(p.shield, p.maxShield)
  assert.equal(p.invuln, 5)
  assert.equal(p.reviveUsed, true)
  p.invuln = 0
  b.hurtUnit(p, 5000, enemy, enemy.p, 'laser')
  assert.ok(b.inHangar)
})

test('Relay Grid never extends enemy pulse range and Linked Wing uses two of the existing pilots', () => {
  const b = build(2, 'gunship', 2)
  const p = b.player,
    enemy = b.roster.teams[1][0]
  const ally = b.units[1],
    hostile = b.roster.teams[1][1]
  ally.p.copy(p.p)
  ally.p.x += 710
  hostile.p.copy(enemy.p)
  hostile.p.x += 710
  ally.hp = 5
  b.combat.special(p, false)
  b.combat.special(p, true)
  b.combat.special(enemy, true)
  assert.equal(b.combat.radius, 850)
  assert.equal(ally.hp, ally.maxHp)
  assert.ok(ally.overdrive > 0)
  assert.equal(hostile.overdrive, 0)
  ally.p.copy(p.p)
  ally.p.y += 50
  b.combat.cannon(p)
  const sync = b.ordnance.active.filter((q) => q.owner?.type === 'craft' && q.owner.role === 'wingman')
  assert.equal(sync.length, 2)
  b.roster.check()
  assert.equal(b.roster.slots(0, false), 20)
})

test('a heavy secondary can capture a damaged battery and redirect its fire, even on a lethal hit', () => {
  const b = build(2, 'bomber'),
    p = b.player,
    c = b.caps[1]
  for (const part of c.points)
    if (part.system === 'shield') b.damageCapital(c, part, part.hp, p, 'laser', part.p)
  const battery = c.find('battery')!,
    engine = c.find('engine')!
  b.damageCapital(c, battery, battery.hp * 0.31, p, 'laser', battery.p)
  b.damageCapital(c, battery, battery.maxHp, p, 'bomb', battery.p)
  assert.equal(battery.hacked, 12)
  assert.equal(battery.hp, 1)
  const ownGuns = b.recorder.siege[0]
  for (let i = 0; i < 24; i++) b.tick()
  assert.ok(engine.hp < engine.maxHp)
  assert.equal(b.recorder.siege[0], ownGuns)
  assert.equal(b.recorder.siege[2], engine.maxHp - engine.hp)
  assert.equal(b.atlas.hull, b.atlas.maxHull)
  assert.equal(b.roster.slots(0), 20)
  b.damageCapital(c, battery, 72, p, 'laser', battery.p)
  assert.ok(!battery.alive)
})

test('Drone Screen heals, intercepts and fires separately from a bomber tail gun', () => {
  const b = build(2, 'bomber'),
    p = b.player
  const ally = b.units[1],
    enemy = b.roster.teams[1][1]
  ally.p.copy(p.p)
  ally.p.z += 62
  ally.hp = 21
  const missile = launch(enemy, b, ally)
  enemy.p.copy(p.p).addScaledVector(p.dir, -138)
  b.combat.automated(p)
  assert.ok(ally.hp > 21)
  assert.equal(missile.life, 0)
  assert.equal(b.combat.interceptions, 1)
  assert.ok(p.turretCd > 0)
  assert.equal(b.ordnance.active.filter((q) => q.owner === p && q.mode === 'turret').length, 2)
  b.roster.check()
})

test('Gunship readout matches real repair range, including a carrier brought back above 50%', () => {
  for (const relay of [false, true]) {
    const b = relay ? build(2, 'gunship', 1) : new Battle(2, 'gunship')
    const p = b.player,
      r = relay ? 850 : 530
    p.p.copy(b.atlas.bay)
    const outside = b.units[3],
      hull = b.units[1],
      shield = b.units[2]
    for (const f of b.roster.teams[0])
      if (f.alive && !f.player) {
        f.p.copy(p.p)
        f.p.x += r + 1
      }
    outside.hp = hull.hp = 8
    shield.shield = 0
    hull.p.copy(p.p)
    hull.p.x += r
    shield.p.copy(p.p)
    shield.p.z -= r / 2
    b.atlas.hull = b.atlas.maxHull * 0.5 - 1
    assert.deepEqual(b.combat.support(), { radius: r, wing: 2, hurt: 2, critical: 1, carrier: true })
    b.combat.special(p, false)
    assert.ok(shield.shield > 0 && hull.hp > 8)
    assert.equal(outside.hp, 8)
    assert.equal(b.combat.support().critical, 0)
    assert.ok(b.atlas.integrity > 0.5)
    assert.equal(b.record.saves, 2)
  }
})

test('a pilot can change one active talent per tier for free and keep every previous unlock', () => {
  const profile = new Profile(),
    s = profile.progress
  s.earned = 60
  for (const branch of tree) for (const perk of branch.path) assert.ok(invest(s, perk.id))
  const legacy = profile.exportCampaign()!
  assert.deepEqual(loadout(s), ['link', 'escort', 'hack', 'drones'])
  assert.equal(available(s), 3)
  assert.equal(s.talents.length, 12)
  assert.ok(profile.restoreCampaign(legacy))
  const saved = profile.progress
  assert.ok(equip(saved, 'rail'))
  assert.ok(equip(saved, 'swarm'))
  assert.equal(equip(saved, 'swarm'), false)
  assert.deepEqual(loadout(saved), ['link', 'swarm', 'hack', 'rail'])
  assert.equal(saved.talents.length, 12)
  assert.equal(available(saved), 3)
  const backup = profile.exportCampaign()!
  assert.deepEqual(previewCampaign(backup), saved)
  for (const equipped of [
    ['rail'],
    ['link', 'link', 'hack', 'rail'],
    ['link', 'swarm', 'hack', 'bogus'],
    {},
    null,
  ]) {
    const copy = JSON.parse(backup)
    copy.progress.equipped = equipped
    assert.ok(!profile.restoreCampaign(JSON.stringify(copy)))
    assert.equal(profile.exportCampaign(), backup)
  }
  const b = new Battle(1, 'strike', saved)
  assert.ok(b.has('swarm') && !b.has('escort'))
  assert.equal(b.train('escort'), false)
  assert.ok(b.dock())
  assert.ok(b.train('escort'))
  assert.ok(!b.has('swarm') && b.has('escort'))
  assert.ok(b.units.slice(1, 3).every((u) => u.role === 'wingman'))
  assert.ok(b.train('drift'))
  assert.ok(!b.has('escort') && b.has('drift'))
  assert.ok(b.units.slice(1, 3).every((u) => u.role !== 'wingman'))
  assert.ok(b.launch('bomber'))
  assert.equal(b.roster.slots(0), 20)
  assert.equal(available(saved), 3)
})
test('a newly unlocked talent also equips itself after a manual choice', () => {
  const p = newCampaign()
  p.earned = 18
  assert.ok(equip(p, 'skim') && equip(p, 'cascade') && equip(p, 'skim'))
  assert.ok(equip(p, 'drift') && equip(p, 'swarm') && equip(p, 'breach'))
  assert.deepEqual(loadout(p), ['skim', 'swarm', 'breach'])
  assert.equal(available(p), 4)
})

test('Relay Grid kill pulses heal wingmates but automatic kills cannot make their pilot self-sustaining', () => {
  const b = build(2, 'gunship', 1),
    p = b.player,
    mate = b.roster.teams[0][1],
    opponent = b.roster.teams[1][6]
  p.shield = 0
  p.hp -= 300
  const integrity = p.hp
  mate.hp = 11
  mate.shield = 0
  mate.p.copy(p.p).addScalar(82)
  opponent.invuln = 0
  b.hurtUnit(opponent, 1e5, p, p.p, 'turret')
  assert.equal(opponent.alive, false)
  assert.equal(mate.hp, 32)
  assert.equal(mate.shield, 28)
  assert.equal(p.hp, integrity)
  assert.equal(p.shield, 0)
  assert.equal(b.record.saves, 1)
  const t = b.enemy.find('defense')!
  b.damageCapital(b.enemy, t, t.hp + 1, p, 'barrage', t.p)
  assert.equal(mate.hp, 64)
  assert.equal(mate.shield, 66)
  assert.equal(p.hp, integrity)
  assert.equal(p.shield, 0)
  b.combat.special(p, false)
  assert.equal(p.hp, integrity + 164)
  assert.equal(p.shield, 148)
  assert.ok(p.fieldCd > 0 && p.specialCd > 0)
  mate.shield = 0
  b.roster.lose(p)
  b.combat.repair(p, 600, 32, 38, 'relay')
  assert.equal(mate.shield, 0)
})
