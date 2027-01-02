import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { Battle } from '../src/game/battle'
import { levels, type Level, STEP, SLOTS } from '../src/game/data'
import { recallTime } from '../src/game/flight'

// Measure unattended carrier pressure. Only the return-to-bay control is
// supplied. No damage, target selection, wave, or cooldown is overridden.
function watch(level: Level) {
  const b = new Battle(level)
  const initial = b.progress.unlocked
  const snapshots = []
  let dockedAt = 0,
    maxRaid = 0,
    shieldAt = 0,
    warped = false,
    previous = -1
  let next = 0
  b.inputs.recall = true
  while (b.live && b.tickCount < 1200 / STEP) {
    b.tick()
    if (!dockedAt && b.inHangar) dockedAt = b.time
    if (b.phase === 'warp') warped = true
    if (b.atlas.shield <= 0 && !shieldAt) shieldAt = b.time
    if (b.tickCount % 30 === 0) {
      b.roster.check()
      if (b.inHangar) assert.equal(b.ai.assigned(b.player), 0)
      let count = 0
      for (const u of b.roster.teams[1]) {
        if (u.alive && u.target?.type === 'system' && u.target.cap === b.atlas) count++
      }
      maxRaid = Math.max(maxRaid, count)
    }
    const second = Math.floor(b.time)
    if ((second >= next || !b.live) && second !== previous) {
      previous = second
      next = second + 30
      snapshots.push({
        second,
        hull: Math.ceil(b.atlas.integrity * 100),
        shield: Math.ceil(b.atlas.shield),
        guns: b.atlas.live('battery'),
        bay: b.atlas.live('hangar'),
        defense: b.atlas.live('defense'),
      })
    }
  }
  const replacements = b.roster.teams.map((team) => team.reduce((n, u) => n + Math.max(0, u.gen - 1), 0))
  assert.ok(dockedAt >= recallTime && dockedAt < recallTime + 2 * STEP)
  assert.ok(replacements.every((total) => total > SLOTS))
  assert.ok(shieldAt > 0 && maxRaid >= 3)
  assert.ok(b.time > 90, 'A new pilot must have time to make several passes')
  assert.equal(b.phase, 'lost', 'Unopposed forces should eventually defeat the fleet in sector ' + level)
  if (level !== 1) assert.ok(!warped)
  if (b.withdrawn) {
    // The final sortie can also be lost with hull left. Prove every
    // possible launch source and the last allied ordnance are gone.
    assert.equal(level, 4)
    assert.equal(b.roster.hasBay(0), false)
    assert.ok(!b.atlas.live('bridge') || !b.atlas.live('battery'))
    assert.equal(b.roster.teams[0].filter((u) => !u.player && u.alive && u.kind === 'bomber').length, 0)
    assert.ok(!b.ordnance.active.some((q) => !q.team && !q.player && q.mode === 'bomb'))
    assert.ok(b.caps[1].points.some((p) => p.alive && p.seals))
  } else assert.equal(b.atlas.integrity, 0)
  assert.equal(b.record.systems + b.record.kills, 0)
  assert.equal(b.progress.unlocked, initial)
  assert.equal(b.progress.cleared, false)
  return {
    level,
    shieldBreak: Math.round(shieldAt),
    lostAt: Math.round(b.time),
    cause: b.primary,
    maxRaid,
    warped,
    replacements,
    snapshots,
  }
}

const report = levels.map(watch)
console.table(
  report.map(({ level, shieldBreak, lostAt, cause, maxRaid, replacements }) => ({
    level,
    shieldBreak,
    lostAt,
    cause,
    maxRaid,
    replacements: replacements.join(' / '),
  })),
)
mkdirSync('artifacts', { recursive: true })
writeFileSync('artifacts/attrition.json', JSON.stringify(report, null, 2) + '\n')
