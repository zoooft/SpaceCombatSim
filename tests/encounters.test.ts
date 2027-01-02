import test from 'node:test'
import { breakMount } from './fixtures'
import assert from 'node:assert/strict'
import { Battle } from '../src/game/battle'
import type { Capital, System } from '../src/game/capital'
import { visible } from '../src/game/aim'
import { STEP } from '../src/game/data'
import { LANCE_TIME, PULSE_SPEED, PULSE_LIMIT } from '../src/game/encounter'

function disable(b: Battle, kind: System, cap: Capital = b.caps[1]) {
  for (const p of cap.points) if (p.system === kind && p.alive) breakMount(b, p)
}

test('a live twin carrier can repair existing emitters only until the opposing launch bay goes dark', () => {
  const b = new Battle(2)
  const [, a, c] = b.caps
  const e = b.encounter
  const s = c.find('shield')!
  b.damageShield(c, 233, b.player, 'laser', s.p)
  b.damageCapital(c, s, 233, b.player, 'laser', s.p)
  const old = s.hp
  e.tick(12.01)
  assert.equal(s.hp, old + 112)
  assert.equal(c.shield, c.maxShield - 121)
  b.damageCapital(c, s, s.hp, b.player, 'laser', s.p)
  e.tick(16.1)
  assert.equal(s.hp, 0)
  assert.equal(c.shield, c.maxShield - s.maxHp)
  assert.ok(e.linked)
  disable(b, 'shield', a)
  disable(b, 'hangar', a)
  const last = c.find('shield')!
  b.damageCapital(c, last, 211, b.player, 'laser', last.p)
  assert.ok(!e.linked)
  e.tick(23)
  assert.equal(last.hp, last.maxHp - 211)
  assert.equal(e.linkPulses, 2)
  assert.ok(b.roster.delay(1) > b.roster.delay(0))
})

test('Citadel ion wave crosses once, strips no hull and permits a timed dodge or trench shelter', () => {
  const g = new Battle(3, 'interceptor')
  const c = g.caps[1],
    e = g.encounter,
    p = g.player
  disable(g, 'shield')
  const pulse = () => {
    e.pulseTime = 0.82
    e.tick(STEP)
    if (!e.sheltered) assert.ok(e.pulseETA < 3.8)
    for (let i = 0; i < Math.ceil((1 + PULSE_LIMIT / PULSE_SPEED) / STEP); i++) e.tick(STEP)
  }
  p.invuln = 0
  p.p.copy(c.p)
  p.p.z += 525
  p.p.y += 262
  p.shield = 52
  pulse()
  assert.equal(p.shield, 10)
  assert.equal(p.hp, p.maxHp)
  pulse()
  assert.equal(p.shield, 0)
  assert.equal(p.hp, p.maxHp)
  p.shield = 52
  p.evadeTime = 0.44
  pulse()
  assert.equal(p.shield, 52)
  p.evadeTime = 0
  p.p.copy(c.p)
  p.p.z -= 514
  p.p.y += 96
  pulse()
  assert.equal(p.shield, 52)
  assert.ok(e.sheltered)
  disable(g, 'defense')
  assert.equal(c.live('battery'), 2)
  assert.ok(!c.coreOpen)
  e.tick(18)
  assert.equal(e.radius, 0)
  assert.equal(e.pulseETA, Infinity)
  disable(g, 'battery')
  assert.ok(c.coreOpen)
  const points = g.record.points
  p.ammo = 0
  e.tick(STEP)
  assert.ok(visible(p.p, c.find('core')!, g.caps))
  p.p.z += 411
  e.tick(STEP)
  assert.equal(g.record.points, points + 1)
  assert.equal(p.ammo, p.spec.payload)
  assert.ok(e.trenchRun)
  e.tick(18)
  assert.equal(e.radius, 0)
  assert.equal(g.record.points, points + 1)
})

test('a rebuilt flagship charges a damaging lance until the bridge is destroyed', () => {
  const b = new Battle(4)
  const c = b.caps[1],
    e = b.encounter
  assert.ok(c.maxShield > new Battle(1).caps[1].maxShield)
  assert.equal(e.charging, false)
  disable(b, 'shield')
  assert.equal(e.charging, true)
  const a = b.atlas
  const old = a.shield
  e.tick(LANCE_TIME - 0.1)
  assert.equal(old, a.shield)
  assert.ok(c.find('bridge')!.charge > 0.96)
  e.tick(0.11)
  assert.equal(e.lances, 1)
  assert.ok(a.shield < old)
  const hull = a.hull
  disable(b, 'bridge')
  assert.equal(c.broadside, Infinity)
  assert.equal(e.charging, false)
  e.tick(81)
  assert.equal(a.hull, hull)
  assert.equal(e.lances, 1)
  b.tick()
  assert.ok(c.v.lengthSq() > 0)
  disable(b, 'engine')
  b.tick()
  assert.ok(c.points.every((p) => p.v.equals(c.v) && c.v.lengthSq() > 0 && c.v.lengthSq() < 0.1))
})

test('wing orders dispatch four existing slots and leave personal escorts and gunship limits intact', () => {
  const b = new Battle(2, 'gunship')
  b.roster.attachEscort()
  const p = b.player
  const pilots = b.roster.teams[0].filter((u) => b.ai.commanded(u))
  assert.equal(pilots.length, 4)
  assert.equal(b.ai.order, 'auto')
  b.inputs.order = true
  b.tick()
  assert.equal(b.ai.order, 'focus')
  assert.ok(p.target?.alive)
  assert.ok(pilots.every((u) => u.target === p.target))
  assert.equal(b.units[1].role, 'wingman')
  assert.equal(b.units[2].role, 'wingman')
  const bomber = b.roster.teams[1].find((v) => v.kind === 'bomber')!
  bomber.p.copy(b.atlas.p)
  bomber.p.y += 351
  bomber.target = b.atlas.find('shield')
  bomber.decision = 1
  b.inputs.order = true
  b.tick()
  assert.equal(b.ai.order, 'guard')
  assert.ok(pilots.filter((u) => u.target === bomber).length >= 2)
  assert.ok(pilots.every((u) => u.target === null || u.target.type === 'craft'))
  b.inputs.order = true
  b.tick()
  assert.equal(b.ai.order, 'auto')
  b.roster.check()
  assert.equal(b.roster.count(0, 'gunship'), 1)
  assert.equal(b.roster.slots(0, false), 20)
})

test('a distinction requires victory and awards at most once, with validated local save round-trip', async () => {
  const { Profile } = await import('../src/game/profile')
  const memory = new Map<string, string>()
  const storage = {
    getItem: (k: string) => memory.get(k) ?? null,
    setItem: (k: string, v: string) => {
      memory.set(k, v)
    },
  }
  const profile = new Profile(storage)
  function sortie(win: boolean) {
    const b = new Battle(1, 'strike', profile.progress)
    const ace = b.roster.teams[1][1]
    ace.invuln = 0
    b.hurtUnit(ace, 1e4, b.player, ace.p, 'laser')
    b.tick()
    assert.ok(b.bonus)
    if (!win) b.bleed(b.atlas, 5e4)
    else {
      disable(b, 'shield')
      for (let i = 0; i < 331; i++) b.tick()
      const target = b.caps[2]
      disable(b, 'shield', target)
      disable(b, 'battery', target)
      disable(b, 'engine', target)
      disable(b, 'core', target)
    }
    profile.save()
    return b
  }
  const lost = sortie(false)
  assert.equal(lost.decorated, false)
  assert.deepEqual(profile.progress.ribbons, [])
  const first = sortie(true)
  assert.equal(first.decorated, true)
  assert.deepEqual(profile.progress.ribbons, [1])
  const replay = sortie(true)
  assert.equal(replay.decorated, false)
  assert.equal(replay.record.points, first.record.points - 2)
  const reloaded = new Profile(storage)
  assert.deepEqual(profile.progress, reloaded.progress)
  const key = 'riftwing:campaign:v1'
  const save = JSON.parse(memory.get(key)!)
  save.ribbons = [1, 1, 2, 4, 5, 'proto']
  save.results[2] = { seconds: 1, kills: 99, points: 'bad' }
  memory.set(key, JSON.stringify(save))
  const repaired = new Profile(storage)
  assert.deepEqual(repaired.progress.ribbons, [1])
  assert.ok(!repaired.progress.results[2])
})
