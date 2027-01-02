import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { Vector3 } from 'three'
import { Battle } from '../src/game/battle'
import { STEP, clamp, type Level } from '../src/game/data'
import { lead } from '../src/game/aim'

// A stock Gunship, commanded exclusively from one turret. No mission
// overrides or shortcuts. Wait out the real refit after every loss.
const seeds = (process.env.SEEDS || '15793,999,18173,49807').split(',').map(Number)
assert.ok(seeds.length && seeds.every(Number.isSafeInteger))

function sortie(level: Level, seed: number, station: 'bow' | 'aft') {
  const b = new Battle(level, 'gunship', undefined, undefined, undefined, seed)
  const { gunner: g, player: p, inputs: i } = b
  const aim = new Vector3()
  let nextChange = 0,
    approaches = 0,
    inside = 0,
    onStation = 0,
    orbit = 0,
    divert = 0,
    refit = 0,
    commands = 0
  while (b.live && b.time < 960) {
    i.clear()
    if (b.inHangar) {
      refit += STEP
      if (p.respawn <= 0 && b.roster.available('gunship', 0)) assert.ok(b.launch('gunship'))
    }
    if (b.controlsEnabled) {
      assert.equal(p.kind, 'gunship')
      if (!g.active) i.seat = station
      else {
        assert.equal(g.seat, station)
        onStation += STEP
        if (
          p.target?.type !== 'system' ||
          !p.target.vulnerable ||
          (p.target !== b.objective && b.time > nextChange)
        ) {
          if (p.target !== b.objective) i.select = 'mission'
          nextChange = b.time + 3.2
        }
        const t = p.target
        if (t?.type === 'system' && t.vulnerable) {
          if ((b.ai.order === 'auto' || b.ai.order === 'guard') && p.ttl > 1) i.order = true
          if (g.mark !== t && !i.select) {
            i.navigate = true
            commands++
          }
          const distance = t.p.distanceTo(g.eye)
          lead(g.eye, t, p.spec.shot, aim)
          aim.sub(g.eye).normalize()
          const dot = aim.dot(g.forward)
          // Only the barrel takes aim. No roll, throttle, velocity or helm inputs.
          i.yaw = clamp(Math.atan2(aim.dot(g.right), dot) * 4.5, -1, 1)
          i.pitch = clamp((Math.asin(aim.y) - Math.asin(g.forward.y)) * 5.2, -1, 1)
          i.boost = distance > 1120
          i.fire = dot > 0.987 && !b.flight.obscured && distance < 1600
          i.secondary = p.lock >= 1 && dot > 0.978 && distance < 1380
          i.action = p.shield < p.maxShield * 0.7 || p.hp < p.maxHp * 0.9 || b.combat.support().critical > 0
          i.pulse = p.ammo < 2 && p.pulseCd <= 0
          i.evade =
            (b.flight.incoming > 0 && b.flight.eta < 1.1) ||
            (b.ai.flakOnPilot > 0 && p.shield < p.maxShield * 0.5 && p.evadeCd <= 0)
          if (t.cap.inside(g.eye)) inside += STEP
        }
        if (g.maneuver === 'Orbit') orbit += STEP
        if (g.maneuver === 'Divert') divert += STEP
        if (g.maneuver === 'Approach') approaches += STEP
      }
    }
    b.tick()
    b.roster.check()
  }
  const [primary, secondary] = b.recorder.weapons.map(Math.round)
  return {
    level,
    seed,
    station,
    phase: b.phase,
    seconds: Math.round(b.time),
    losses: b.record.deaths,
    kills: b.record.kills,
    atlas: b.record.carrier,
    primary,
    secondary,
    commands,
    onStation: Math.round(onStation),
    refit: Math.round(refit),
    approach: Math.round(approaches),
    diverted: Math.round(divert),
    orbit: Math.round(orbit),
    inside: Math.round(inside),
    seals: b.recorder.seals,
  }
}
const results = []
for (const seed of seeds)
  for (const level of [2, 3, 4] as const)
    for (const station of ['bow', 'aft'] as const) {
      const result = sortie(level, seed, station)
      console.log(
        seed,
        level,
        station,
        result.phase,
        result.seconds + 's',
        result.losses + ' losses',
        result.inside + 's inside envelope',
        result.primary + ' cannon',
        result.secondary + ' rocket',
      )
      results.push(result)
    }
mkdirSync('artifacts', { recursive: true })
writeFileSync('artifacts/gunnery.json', JSON.stringify(results, null, 2) + '\n')
for (const r of results) {
  assert.ok(r.onStation > 0 && r.inside > 0 && r.orbit > 0)
  assert.ok(r.primary > 0 && r.secondary > r.primary, 'Use siege rockets for armored systems')
  if (process.env.ENFORCE === '1') assert.equal(r.phase, 'won')
}
