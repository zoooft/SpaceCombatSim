import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { Effects } from '../src/art/effects'
import { Battle } from '../src/game/battle'
import { silent, type HitLayer } from '../src/game/actors'
import { STEP } from '../src/game/data'

test('shake follows a passing broadside, not distant engines or the infinite extension of a beam', () => {
  const fx = new Effects(),
    b = new Battle(4),
    origin = new Vector3(0, 0, 3000),
    end = new Vector3(0, 0, -1300)
  const pilot = new Vector3(0, 0, -3600)
  fx.add('boost', origin, 32, 1, undefined, pilot)
  fx.add('flak', origin, 70, 1, undefined, pilot)
  fx.add('beam', origin, 13, 1, end, pilot)
  assert.equal(fx.shake, 0)
  assert.equal(fx.glare, 0)
  pilot.set(102, 0, -250)
  fx.add('beam', origin, 13, 1, end, pilot)
  assert.ok(fx.shake > 0.61 && fx.glare > 0.06)
  for (let i = 0; i < 60; i++) fx.advance(b, STEP)
  assert.ok(fx.shake < 0.01 && fx.glare === 0)
  fx.add('system', pilot, 130, 1, undefined, pilot)
  assert.ok(fx.shake > 0.89 && fx.glare > 0.06)
})

test('a saturated optical pool drains and can render a new impact without touching the combat RNG', () => {
  const fx = new Effects(),
    b = new Battle(3),
    ref = new Battle(3)
  for (let i = 0; i < 100; i++) fx.add('core', b.enemy.p, 300, 1, undefined, b.player.p)
  const allocated = fx.count
  assert.ok(allocated > 1000 && allocated < 2100)
  for (let i = 0; i < 10; i++) fx.add('blast', b.player.p, 64, 0)
  assert.equal(fx.count, allocated)
  for (let i = 0; i < 300; i++) fx.advance(b, STEP)
  assert.equal(fx.count, 0)
  fx.add('shield', b.player.p, 42, 0)
  assert.ok(fx.count > 0 && fx.count < 10)
  assert.equal(b.rng(), ref.rng())
})

test('hit confirms and plating score record the exact physical damage and stop at the mission armor floor', () => {
  const hits: Array<[number, HitLayer]> = []
  const b = new Battle(4, 'strike', undefined, undefined, {
    ...silent,
    confirm(amount, _kill, layer) {
      hits.push([amount, layer])
    },
  })
  const c = b.enemy,
    p = b.player,
    t = c.find('battery')!
  const at = c.toWorld(new Vector3(0, 139, -1917), new Vector3())
  const start = c.hull
  b.damageShield(c, 28, p, 'laser', t.p)
  assert.deepEqual(hits[0], [28, 'shield'])
  b.damageCapital(c, t, 37, p, 'laser', t.p)
  assert.deepEqual(hits[1], [37, 'system'])
  const old = c.hull
  assert.ok(c.inside(at) && old < start && c.shield > 0)
  b.damageCapital(c, null, 100, p, 'laser', at)
  assert.deepEqual(hits[2], [24, 'hull'])
  assert.equal(b.recorder.plating[0], 24)
  assert.equal(b.recorder.energy[0], 28)
  assert.equal(b.recorder.siege[0], 37)
  assert.equal(c.hull, old - 24)
  assert.equal(c.burns.filter((a) => a.hot > 0).length, 1)
  b.damageCapital(c, null, 1e8, p, 'bomb', at)
  assert.equal(c.hull, c.maxHull * 0.055)
  const paid = b.recorder.plating[0]
  assert.ok(Math.abs(paid - (old - c.hull)) < 0.05)
  b.damageCapital(c, null, 150, p, 'laser', at)
  assert.equal(b.recorder.plating[0], paid)
  assert.equal(hits.length, 4)
})

test('weapon breakdown counts only pilot hardpoint damage, capped at remaining HP, and one release per load', () => {
  const b = new Battle(2, 'gunship'),
    p = b.player,
    c = b.enemy,
    t = c.find('defense')!,
    r = b.recorder
  const stock = p.ammo
  b.flight.target(null)
  b.combat.secondary(p)
  const victim = b.roster.teams[1][2]
  b.flight.target(victim)
  p.lock = 1
  b.combat.secondary(p)
  b.combat.secondary(p, undefined, true)
  assert.equal(stock - p.ammo, 2)
  assert.equal(r.releases, 2)
  assert.equal(r.guided, 1)
  b.damageShield(c, 99, p, 'laser', t.p)
  b.damageCapital(c, null, 120, p, 'barrage', t.p)
  b.damageCapital(c, t, 50, b.roster.teams[0][4], 'bomb', t.p)
  assert.equal(r.siege[0], 0)
  assert.ok(r.siege[1] > 0)
  const before = t.hp
  b.damageCapital(c, t, 19, p, 'laser', t.p)
  b.damageCapital(c, t, 11, p, 'turret', t.p)
  b.damageCapital(c, t, 24, p, 'lance', t.p)
  b.damageCapital(c, t, 12, p, 'turret', t.p, 1)
  b.damageCapital(c, t, 1e5, p, 'barrage', t.p)
  assert.deepEqual([...r.weapons], [19, before - 66, 11, 36])
  assert.equal(r.siege[0], before)
  assert.equal(
    r.weapons.reduce((total, amount) => total + amount, 0),
    before,
  )
  assert.ok(t.hp === 0 && r.energy[0] && r.plating[0])
})
