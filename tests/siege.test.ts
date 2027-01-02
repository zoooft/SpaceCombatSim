import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { Battle, END_TIME } from '../src/game/battle'
import { STEP } from '../src/game/data'
import { breakMount } from './fixtures'
import { flightHint } from '../src/ui/guidance'

test('a sealed face marks a real run, and suppressing flak gives the wing a time-limited opening', () => {
  const b = new Battle(4, 'bomber')
  const emitter = b.enemy.find('shield')!
  b.damageCapital(b.enemy, emitter, 1e5, b.player, 'bomb', emitter.p)
  assert.equal(b.cover.request, emitter)
  assert.equal(b.cover.charge, 0)
  for (let frame = 0; frame < 24; frame++) b.tick()
  for (const slot of [4, 15]) {
    const u = b.roster.teams[0][slot]
    assert.equal(u.kind, 'bomber')
    assert.equal(u.target, emitter)
  }
  const bank = b.enemy.find('defense')!
  breakMount(b, bank)
  assert.ok(b.cover.coverRun && b.cover.ready)
  assert.equal(b.cover.volleys, 0)
  b.time += 1.5
  b.cover.tick()
  assert.equal(b.cover.volleys, 1)
  assert.equal(b.ordnance.active.filter((q) => q.mode === 'bomb').length, 0)
  assert.equal(b.recorder.seals, 0, 'shot from outside reaches the field first')
  b.time += 29
  assert.equal(b.cover.coverRun, false)
  b.time += 40
  assert.equal(b.cover.request, null)
})

test('stripping every generator face changes ambush orders from direct bombing to shield depletion', () => {
  const b = new Battle(1, 'bomber')
  const c = b.enemy,
    p = b.player
  assert.ok(!b.finishField)
  for (const pt of c.points)
    if (pt.system === 'shield') {
      b.damageCapital(c, pt, pt.hp, p, 'bomb', pt.p)
    }
  const part = c.find('shield')!
  b.flight.target(part)
  b.refreshObjective()
  assert.ok(b.finishField)
  assert.match(b.detail, /outside/i)
  assert.match(flightHint(b, false, false), /shell/)
  p.p.copy(part.p)
  p.p.y += 250
  b.flight.tick(STEP)
  b.refreshObjective()
  assert.equal(b.flight.field, c)
  assert.ok(b.flight.crossing > 0.9)
  assert.match(b.detail, /climb/i)
  assert.match(flightHint(b, false, false), /exit marker/)
  p.p.y += 2 * c.bound
  b.flight.tick(STEP)
  assert.equal(b.flight.field, null)
  assert.ok(b.flight.crossing > 0.9)
})

function damagedFleet() {
  const b = new Battle(4, 'bomber'),
    c = b.caps[1]
  for (const p of c.points) if (p.system === 'shield') breakMount(b, p)
  const core = c.find('core')!
  for (const p of c.points) if (p.required && p.alive) breakMount(b, p)
  assert.ok(core.vulnerable)
  const cannon = b.atlas.find('battery')!
  for (let n = 0; n < 2; n++) b.damageCapital(c, core, 100, cannon, 'turret', core.p)
  assert.equal(core.seals, 1)
  breakMount(b, b.atlas.find('hangar')!)
  breakMount(b, cannon)
  const wing = b.roster.teams[0].filter((u) => !u.player && u.kind === 'bomber')
  for (let n = 1; n < wing.length; n++) b.roster.lose(wing[n])
  b.tick()
  assert.equal(b.siegeAtRisk, true)
  assert.equal(b.phase, 'combat')
  return { b, core, u: wing[0] }
}

test('the last physical wing can break the final seal with a bomb already in flight after losing the launch bay', () => {
  for (const hit of [true, false]) {
    const { b, core, u } = damagedFleet()
    const aim = new Vector3(0, hit ? -1 : 1, 0)
    const shot = core.p.clone()
    shot.y += core.radius + 90
    const q = b.ordnance.allocate(u, 0, 'bomb', shot, aim, 314, 180, 0.62, core)!
    b.roster.lose(u)
    b.tick()
    assert.ok(q.active)
    assert.equal(b.phase, 'combat')
    for (let i = 0; i < 50; i++) b.tick()
    assert.equal(b.withdrawn, !hit)
    if (hit) {
      assert.equal(core.seals, 0)
      assert.ok(b.atlas.active)
      assert.equal(b.phase, 'combat')
      breakMount(b, core)
    } else {
      assert.equal(core.seals, 1)
      assert.equal(b.primary, 'Strike wing lost')
      assert.ok(b.atlas.active)
    }
    for (let f = 0; f <= END_TIME / STEP; f++) b.tick()
    assert.equal(b.phase, hit ? 'won' : 'lost')
    assert.equal(b.progress.cleared, hit)
  }
})

test('a destroyed flight deck keeps the rescue tender available to a pilot only', () => {
  const b = new Battle(2, 'gunship'),
    r = b.roster
  breakMount(b, b.atlas.find('hangar')!)
  for (const u of r.teams[0]) r.lose(u)
  for (let n = 0; n < 80; n++) r.tick(1)
  assert.equal(r.slots(0, false), 0)
  assert.equal(r.launches[0], 0)
  assert.ok(b.launch('strike'))
  assert.ok(b.player.alive && !b.player.home)
  assert.equal(r.slots(0, false), 1)
  assert.ok(b.player.p.distanceTo(b.atlas.bay) > 500)
  r.check()
})

test('an Ambush attack can follow a clear field exit from either face without losing the selected generator', () => {
  for (const sign of [-1, 1]) {
    const g = new Battle(1, 'bomber')
    const c = g.enemy,
      p = g.player,
      marker = c.find('shield')!
    g.damageShield(c, c.shield * 0.94, p, 'ion', marker.p)
    c.toWorld(p.p.set(281, sign * 403, -2041), p.p)
    p.aimAt(marker.p.x, marker.p.y, marker.p.z)
    p.v.copy(p.dir).multiplyScalar(48)
    g.flight.target(marker)
    g.flight.tick(STEP)
    const run = g.flight.approach
    assert.ok(g.finishField && c.inside(p.p))
    assert.ok(run.active && run.exiting)
    assert.equal(g.flight.fieldRange, Infinity)
    assert.equal(g.flight.fieldAttack, false)
    assert.ok(!c.inside(run.point))
    assert.equal(c.cast(p.p, run.point.clone().sub(p.p), p.radius), 2)
    assert.ok((run.point.y - c.p.y) * sign > 0)
    p.p.copy(run.point)
    g.flight.tick(STEP)
    assert.ok(!run.active && !run.exiting)
    assert.equal(p.target, marker)
    assert.ok(g.flight.fieldRange > 0 && g.flight.fieldRange < p.p.distanceTo(marker.p))
    assert.equal(g.flight.fieldAttack, true)
    g.damageShield(c, c.shield, p, 'laser', marker.p)
    assert.equal(g.flight.fieldAttack, false)
  }
})

test('a live escort track follows the nearest assigned bomber and correctly prioritizes its pursuer', () => {
  const b = new Battle(4, 'strike')
  const point = b.enemy.find('shield')!
  b.damageCapital(b.enemy, point, 1e5, b.player, 'missile', point.p)
  const wing = b.roster.teams[0],
    lead = wing[4],
    reserve = wing[15]
  const hostile = b.roster.teams[1],
    escort = hostile[2],
    talon = hostile[7]
  for (const unit of b.units) unit.target = null
  b.flight.target(point)
  const marked = () => b.cover.escort
  const pursuer = () => b.cover.pursuer
  assert.equal(marked(), null)
  lead.p.copy(point.p).addScalar(435)
  reserve.p.copy(point.p).addScalar(913)
  lead.target = reserve.target = point
  assert.equal(marked()?.id, lead.id)
  escort.p.copy(lead.p)
  escort.p.x += 1301
  escort.target = lead
  escort.targetGen = lead.gen
  assert.equal(pursuer(), null)
  escort.p.x -= 100
  assert.equal(pursuer()?.id, escort.id)
  talon.elite = talon.ace = true
  b.flight.select('priority')
  assert.ok(b.player.target === talon)
  b.flight.select('priority')
  assert.ok(b.player.target === escort)
  assert.equal(marked()?.id, lead.id)
  escort.targetGen--
  assert.equal(pursuer(), null)
  lead.target = null
  assert.equal(marked()?.id, reserve.id)
  b.roster.lose(reserve)
  assert.ok(!b.cover.escort)
})
