import test from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/game/battle'
import { silent, type SoundCue } from '../src/game/actors'
import { STEP, levels } from '../src/game/data'
import { evadeCooldown } from '../src/game/flight'

// Isolate a clear two-on-one approach above the fleet. Both attackers have
// ordnance ready. Only their normal director and weapon code can create a
// guided round. The player holds position until the warning goes critical.
test('one hostile lock at a time, escalating cues and a fair flare window across all sectors', () => {
  let previous = Infinity
  for (const level of levels) {
    const signals: [SoundCue, number][] = []
    let seconds = 0
    const b = new Battle(level, 'strike', undefined, undefined, {
      ...silent,
      cue(type) {
        signals.push([type, seconds])
      },
    })
    const p = b.player
    p.p.set(0, 850, 1280)
    p.v.setScalar(0)
    p.throttle = 0
    p.invuln = 0
    const attackers = [b.units[22], b.units[26]]
    for (const [i, u] of attackers.entries()) {
      u.p.set(i === 0 ? -92 : 92, 850, 530)
      u.aimAt(p.p.x, p.p.y, p.p.z)
      u.v.setScalar(0)
      u.target = p
      u.targetGen = p.gen
      u.fireCd = 15
      u.secondaryCd = 0
      u.decision = 18
    }
    for (let i = 0; i < 270 && !b.flight.incoming; i++) {
      b.time = seconds = 9.5 + i * STEP
      b.tickCount++
      for (const u of attackers) b.ai.fly(u, STEP)
      b.combat.tick(STEP)
      if (seconds < 10) assert.equal(b.flight.warning, 0)
      assert.equal(b.flight.tailing, 2)
      assert.ok(attackers.filter((u) => u.seeking > 0).length <= 1)
    }
    assert.equal(b.flight.incoming, 1)
    assert.ok(b.flight.eta > 1)
    assert.equal(b.ordnance.active.length, 1)
    const round = b.ordnance.active[0]
    assert.equal(round.target, p)
    assert.equal(round.tracking, true)
    const tones = signals.filter(([cue]) => cue === 'alert').map(([, time]) => time)
    assert.ok(tones.length >= 4)
    assert.ok(tones[1] - tones[0] > tones.at(-1)! - tones.at(-2)!)
    assert.ok(b.time - tones[0] >= 1.5, 'lock should give the pilot time to react')
    assert.ok(b.time < previous, 'lock time should shorten with each mission')
    previous = b.time
    for (let i = 0; i < 240 && b.flight.eta > 0.47 && b.flight.incoming; i++) {
      seconds += STEP
      b.time = seconds
      b.combat.tick(STEP)
    }
    assert.ok(b.flight.eta <= 0.47 && b.flight.incoming === 1)
    assert.ok(signals.some(([cue]) => cue === 'warning'))
    assert.equal(round.tracking, true)
    const shield = p.shield
    b.inputs.evade = true
    b.flight.tick(STEP)
    assert.equal(p.evadeCd, evadeCooldown)
    assert.ok(p.evadeTime > 0)
    assert.equal(b.ai.assigned(p), 0)
    assert.equal(round.tracking, false)
    for (let i = 0; i < 24; i++) b.combat.tick(STEP)
    assert.equal(round.active, false)
    assert.equal(p.shield, shield)
    assert.equal(b.flight.incoming, 0)
  }
})
