import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { Battle } from '../src/game/battle'
import { sector } from '../src/game/capital'
import { flakLine, flakRange } from '../src/game/aim'
import { AttackLane, LaunchTarget } from '../src/game/planning'
import { levels, ships, STEP } from '../src/game/data'
import { breakMount } from './fixtures'

test('recon offers at least one reachable direct firing lane to every active enemy system', () => {
  const lane = new AttackLane(),
    v = new Vector3()
  for (const level of levels) {
    const fleet = sector(level)
    for (const c of fleet.slice(1))
      for (const p of c.points) {
        if (!p.vulnerable) continue
        for (let i = 0; i < 128; i++) {
          const a = i * 2.39996323,
            y = 1 - (i + 0.5) / 64,
            s = Math.sqrt(1 - y * y)
          lane.probe(p, v.set(Math.sin(a) * s, y, Math.cos(a) * s), 'bomber', fleet)
          if (lane.state === 'clear') break
        }
        assert.equal(lane.state, 'clear', c.name + ' ' + p.designation)
        assert.ok(lane.range < lane.depth && c.inside(lane.point))
        assert.ok(Math.abs(lane.point.distanceTo(p.p) - lane.range) < 1e-6)
        assert.ok(lane.range > p.radius + ships.bomber.radius)
        assert.ok(!c.inside(lane.start.p))
      }
  }
})

test('the projected flak count uses live faces and drops as each gun is knocked out', () => {
  const lane = new AttackLane(),
    b = new Battle(2, 'bomber')
  const cap = b.caps[1],
    ventral = cap.points.find((p) => p.ventral)!,
    bay = cap.find('hangar')!
  const above = new Vector3(0, 1, 0),
    below = new Vector3(0, -1, 0)
  lane.probe(ventral, above, 'bomber', b.caps)
  assert.equal(lane.state, 'blocked')
  lane.probe(ventral, below, 'bomber', b.caps)
  assert.equal(lane.state, 'clear')
  assert.ok(lane.cover.length && lane.cover.every((p) => p.ventral))
  lane.probe(bay, above, 'bomber', b.caps)
  assert.equal(lane.state, 'clear')
  assert.equal(lane.cover.length, 2)
  const [one, two] = lane.cover
  for (const gun of lane.cover) {
    assert.ok(!gun.ventral && gun.p.distanceTo(lane.point) <= flakRange(cap))
    assert.ok(flakLine(gun, { p: lane.point, radius: ships.bomber.radius }, b.caps))
  }
  breakMount(b, one)
  lane.probe(bay, above, 'bomber', b.caps)
  assert.equal(lane.cover.length, 1)
  assert.equal(lane.cover[0].id, two.id)
  breakMount(b, two)
  lane.probe(bay, above, 'bomber', b.caps)
  assert.equal(lane.cover.length, 0)
  const inside = lane.range
  b.damageShield(cap, cap.shield, b.player, 'missile', bay.p)
  lane.probe(bay, above, 'bomber', b.caps)
  assert.ok(lane.range > inside && !lane.depth)
  assert.equal(lane.state, 'clear')
})

test('a single launch mark follows the moving deck and expires on arrival or target loss', () => {
  const b = new Battle(2, 'strike'),
    plans = sector(2),
    choice = new LaunchTarget()
  const design = plans[1].points.find((t) => t.ventral)!,
    c = b.caps[1]
  const p = b.player,
    actual = c.points.find((t) => t.id === design.id)!
  const a = design.local.x < 0 ? -2.26 : 2.26,
    e = -0.91
  const dir = new Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e))
  choice.toggle(plans[0].points[0])
  choice.toggle(plans[1].find('core')!)
  assert.equal(choice.label, '')
  choice.toggle(design, dir)
  dir.set(0, 0, 0)
  assert.ok(choice.marked(actual) && choice.resolve(b) === actual)
  assert.ok(choice.resolve(new Battle(4)) === null)
  choice.apply(b)
  assert.ok(p.target === actual && p.target !== design && !p.lock && !choice.label)
  const guide = b.flight.approach
  b.tick()
  assert.ok(guide.entry && guide.active && !guide.exiting)
  const oldLocal = c.toLocal(guide.point, new Vector3()),
    first = guide.point.clone()
  for (let j = 0; j < 120; j++) b.tick()
  assert.ok(guide.point.distanceTo(first) > 4)
  assert.ok(c.toWorld(oldLocal, new Vector3()).distanceTo(guide.point) < 1)
  p.p.copy(guide.point)
  guide.update(p, actual, b.caps, false, STEP)
  assert.ok(!guide.entry && !guide.active)
  p.p.copy(b.atlas.bay)
  b.flight.target(b.objective)
  choice.toggle(actual)
  breakMount(b, actual)
  assert.equal(choice.resolve(b), null)
  choice.apply(b)
  assert.ok(p.target === b.objective && !choice.label)
})
