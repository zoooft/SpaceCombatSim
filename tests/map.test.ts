import test from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/game/battle'
import { MapCursor } from '../src/ui/mapCursor'

test('plot selection rejects spoiled targets and never transfers a lock to a replacement', () => {
  const b = new Battle(1),
    plot = new MapCursor(),
    p = b.player
  const u = b.roster.teams[1][2],
    allied = b.roster.teams[0][2]
  plot.begin(800, 600)
  plot.pin(u, 424, 300, 18)
  plot.pin(allied, 425, 300, 18)
  plot.move(0.5, 0.5, false)
  plot.move(0.03125, 0, true)
  assert.equal(plot.hover()?.mark, u)
  const original = p.target
  u.assign('interceptor', false, 'defend')
  assert.equal(plot.choose(b, true), false)
  assert.equal(p.target, original)
  assert.equal(b.ai.order, 'auto')
  plot.begin(800, 600)
  plot.pin(u, 424, 300, 18)
  assert.ok(plot.choose(b, true))
  assert.equal(b.ai.order, 'focus')
  assert.equal(p.target, u)
  assert.equal(p.targetGen, u.gen)
  assert.equal(p.lock, 0)
  plot.pin('guard', 100, 100, 100, 100, true)
  plot.move(0.1, 0.1, false)
  assert.ok(plot.choose(b, false))
  assert.equal(b.ai.order, 'guard')
  assert.equal(p.target, u)
  plot.close()
  assert.ok(!plot.visible && !plot.count && plot.points.every((a) => a.mark === null))
})

test('tactical marks allow early picket strikes but respect sealed reactors and the battle phase', () => {
  const b = new Battle(1),
    plot = new MapCursor()
  plot.begin(900, 700)
  plot.move(0.45, 0.5, false)
  const guard = b.caps[2].find('shield')!,
    core = b.caps[1].find('core')!
  plot.pin(b.caps[2].find('core')!, 405, 350, 12)
  plot.pin(core, 405, 350, 12)
  assert.ok(!plot.choose(b, true))
  plot.pin(guard, 405, 350, 12)
  assert.ok(plot.choose(b, false))
  assert.equal(b.player.target, guard)
  assert.equal(b.objective?.cap, b.caps[1])
  plot.begin(900, 700)
  const m = b.caps[1].find('shield')!
  plot.pin(m, 404, 348, 12)
  assert.ok(plot.choose(b, false))
  assert.equal(b.player.target, m)
  b.dock()
  assert.ok(!plot.choose(b, true))
  assert.equal(b.ai.order, 'auto')
})
