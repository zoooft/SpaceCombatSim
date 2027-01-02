import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { THREAT_MEMORY, THREAT_RANGE } from '../src/game/flight'
import { STEP } from '../src/game/data'

test('close radar threats, recent hits and threat selection all follow the correct airframe', () => {
  const b = new Battle(2),
    p = b.player,
    e = b.roster.teams[1][2]
  const near = b.roster.teams[1][4]
  p.p.set(0, 4600, 0)
  e.p.copy(p.p).addScaledVector(p.dir, THREAT_RANGE + 1)
  near.p.copy(p.p).addScaledVector(p.dir, 61)
  e.target = p
  e.targetGen = p.gen
  e.fired = true
  assert.ok(!b.flight.closeAttack(e))
  e.p.copy(p.p).addScaledVector(p.dir, -THREAT_RANGE + 1)
  b.flight.warn(STEP)
  assert.ok(b.flight.closeAttack(e))
  b.flight.select('threat')
  assert.equal(p.target, e)
  e.target = null
  e.fired = false
  assert.ok(b.flight.closeAttack(e))
  b.time += THREAT_MEMORY + 0.1
  assert.ok(!b.flight.closeAttack(e))
  p.invuln = 0
  b.hurtUnit(p, 5, e, e.p, 'laser')
  assert.ok(b.flight.closeAttack(e))
  e.assign('strike', false, 'defend')
  assert.ok(!b.flight.closeAttack(e))
  e.target = p
  e.targetGen = p.gen
  assert.ok(b.flight.closeAttack(e))
  p.gen++
  assert.ok(!b.flight.closeAttack(e))
})
test('fighter priority tracks the elite wing, other aces, then an attacking bomber', () => {
  const b = new Battle(2, 'strike')
  const [talon, ace, raid] = b.roster.teams[1]
  for (const u of b.roster.teams[1]) {
    u.ace = false
    u.target = null
  }
  talon.elite = talon.ace = ace.ace = true
  raid.assign('bomber', false, 'defend')
  raid.target = b.atlas.find('hangar')!
  for (const expected of [talon, ace, raid]) {
    b.flight.select('priority')
    assert.ok(b.player.target === expected)
  }
})

test('elite contacts appear only after launch and queued elites cannot slip through a closed hangar', () => {
  const b = new Battle(1, 'interceptor')
  const u = b.roster.teams[1][7]
  b.roster.lose(u)
  b.time = 42
  b.cover.tick()
  assert.equal(b.cover.strength, 3)
  assert.equal(b.cover.airborne, 2)
  assert.ok(!u.elite)
  const bay = b.enemy.find('hangar')!
  b.damageCapital(b.enemy, bay, 1e6, b.player, 'bomb', bay.p)
  b.cover.tick()
  assert.equal(b.cover.strength, 2)
  assert.equal(b.cover.airborne, 2)
  assert.ok(!b.roster.hasBay(1))
  b.roster.tick(100)
  b.cover.tick()
  assert.ok(!u.alive)
})

test('return to objective picks the current live mission mark after a dogfight and preserves an acquired lock', () => {
  for (const level of [1, 2, 3, 4] as const) {
    const g = new Battle(level, 'strike')
    g.flight.select('priority')
    assert.equal(g.player.target?.type, 'craft')
    g.flight.select('mission')
    assert.equal(g.player.target?.id, g.objective?.id)
    assert.ok(g.objective?.vulnerable)
    g.player.lock = 1
    g.flight.select('mission')
    assert.equal(g.player.lock, 1)
    if (level === 4) {
      g.damageShield(g.enemy, 1e7, g.player, 'ion', g.enemy.p)
      g.flight.select('mission')
      assert.equal(g.objective?.system, 'bridge')
      assert.equal(g.player.target?.id, g.objective?.id)
      assert.equal(g.player.lock, 0)
    }
  }
})
