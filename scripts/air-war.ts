import { Battle } from '../src/game/battle'
import { Pilot } from '../tests/pilot'
import { levels, STEP } from '../src/game/data'
import { writeFileSync, mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'

// Proof of the alternative victory route. No steering toward hulls,
// no hardpoint selection, no aimed siege shots, no injected damage.
// The reduced-duty study also leaves the pilot silent between passes.
const seed = Number(process.env.SEED || 15793)
const duty = Number(process.env.DUTY || 1)
const results = []
for (const level of levels) {
  for (const kind of ['interceptor', 'strike'] as const) {
    const b = new Battle(level, kind, undefined, undefined, undefined, seed + level * 33)
    const pilot = new Pilot(kind, false, true)
    let tracking = 0,
      firing = 0,
      assault = 0,
      noDefenders = null,
      lastLaunch = null
    let lastBay: number | null = null
    while (b.live && b.time < 960) {
      pilot.fly(b)
      const i = b.inputs,
        p = b.player
      if ((b.time % 8) / 8 > duty) i.fire = i.secondary = i.action = false
      if (p.target?.type === 'craft' && b.controlsEnabled) tracking += STEP
      if (i.fire || i.secondary || i.action) {
        firing += STEP
        if (p.target?.type !== 'craft') assault++
      }
      assert.ok(!i.select || i.select === 'priority' || i.select === 'threat' || i.select === 'reticle')
      b.tick()
      if (!b.roster.hasBay(1)) {
        if (lastLaunch === null) {
          lastLaunch = b.roster.launches[1]
          lastBay = b.time
        }
        assert.equal(b.roster.launches[1], lastLaunch)
        if (!b.roster.slots(1, false) && noDefenders === null) noDefenders = Math.round(b.time)
      }
    }
    const r = {
      level,
      kind,
      phase: b.phase,
      time: Math.round(b.time),
      kills: b.record.kills,
      losses: b.record.deaths,
      volleys: b.cover.volleys,
      seals: b.recorder.seals,
      atlas: b.record.carrier,
      dry: lastBay === null ? null : Math.round(lastBay),
      noDefenders,
      tracking: Math.round(tracking),
      firing: Math.round(firing),
      assault,
      wingDamage: Math.round(b.recorder.siege[1]),
      batteryDamage: Math.round(b.recorder.siege[2]),
    }
    results.push(r)
    console.log(
      level,
      kind,
      b.phase,
      r.time + 's',
      r.kills + ' kills',
      r.losses + ' losses',
      r.volleys + ' salvos',
      r.seals + ' seals',
      r.atlas + '% Atlas',
    )
    assert.equal(assault, 0, 'Pilot must not fire at a subsystem')
    assert.ok(r.wingDamage + r.batteryDamage > 0)
    b.roster.check()
  }
}
mkdirSync('artifacts', { recursive: true })
writeFileSync(
  'artifacts/air-war-' + seed + '-' + duty + '.json',
  JSON.stringify({ seed, duty, results }, null, 2),
)
if (process.env.ENFORCE === '1') assert.ok(results.every((r) => r.phase === 'won'))
