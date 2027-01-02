import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { Battle } from '../src/game/battle'
import { classes, levels, type Level, type ShipClass, STEP } from '../src/game/data'
import { invest, newCampaign, tree } from '../src/game/profile'
import { Pilot } from '../tests/pilot'

// Simulation-time study. By default pilots start untrained. If a Gunship
// is in drydock after a loss the test pilot launches an available Bomber.
// Compare equal starting seeds. Flights diverge naturally after an evasion.
const paths = process.env.TALENT_PATHS === '1'
const seeds = (process.env.SEEDS || (paths ? '999' : '999,18173,49807')).split(',').map(Number)
assert.ok(seeds.length > 0 && seeds.every(Number.isSafeInteger))
const compare = !paths && process.env.COMPARE !== '0'
const maxSeconds = 960
const rounded = (v: number) => Math.round(v * 10) / 10
const mean = (values: number[]) => rounded(values.reduce((a, b) => a + b, 0) / Math.max(1, values.length))

function testFlight(
  level: Level,
  kind: ShipClass,
  seed: number,
  evade: boolean,
  branch?: (typeof tree)[number],
) {
  const save = newCampaign()
  if (branch) {
    save.earned = branch.path.reduce((total, talent) => total + talent.cost, 0)
    for (const perk of branch.path) assert.ok(invest(save, perk.id))
  }
  const b = new Battle(level, kind, save, undefined, undefined, seed + level * 531)
  if (branch)
    assert.deepEqual(
      [...b.talents],
      branch.path.map((p) => p.id),
    )
  const pilot = new Pilot(kind)
  let firstBreak: number | null = null
  let exposed = 0,
    warning = 0,
    underFire = 0,
    worst = 0,
    peak = 0,
    launchTime = 0
  let jump: number | null = null,
    lastLaunch = -1
  const player = b.player
  while (b.live && b.time < maxSeconds) {
    pilot.fly(b)
    if (!evade) b.inputs.evade = false
    b.tick()
    if (b.phase === 'warp' && jump === null) {
      jump = rounded(b.time)
      lastLaunch = b.roster.launches[1]
      assert.equal(b.caps[1].shield, 0)
    }
    if (jump !== null) assert.equal(b.roster.launches[1], lastLaunch, 'No reinforcements after warp')
    if (!player.alive || b.phase !== 'combat') continue
    if (firstBreak === null && b.recorder.breaks > 0) firstBreak = rounded(b.time)
    launchTime += STEP
    if (player.shield <= 0) exposed += STEP
    if (b.flight.incoming) warning += STEP
    if (b.time - player.lastDamage < 1) underFire += STEP
    if (b.tickCount % 30 === 0) {
      b.roster.check()
      worst = Math.max(worst, b.ai.assigned(player))
      peak = Math.max(peak, b.ordnance.active.length)
    }
  }
  const r = b.recorder
  const score = {
    seed,
    branch: branch?.title,
    level,
    kind,
    evade,
    phase: b.phase,
    seconds: rounded(b.time),
    jump,
    fiveToTen: b.won && b.time >= 300 && b.time <= 600,
    losses: b.record.deaths,
    kills: b.record.kills,
    systems: b.record.systems,
    talon: b.cover.downed,
    teamLossesToTalon: b.cover.losses,
    reinforcedWings: b.cover.rallies,
    salvos: b.cover.volleys,
    missilesShaken: r.shaken,
    outflown: r.outflown,
    energy: Array.from(r.energy, rounded),
    batteries: [...b.fleet.shots],
    launches: [...b.roster.launches],
    incomingSeconds: rounded(warning),
    firstBreak,
    unshieldedSeconds: rounded(exposed),
    underFire: rounded(underFire),
    inFlight: rounded(launchTime),
    breaks: r.breaks,
    impacts: r.impacts,
    seals: r.seals,
    incoming: {
      weapons: rounded(r.hits[0]),
      ordnance: rounded(r.hits[1]),
      turrets: rounded(r.hits[2]),
      collisions: rounded(r.hits[3]),
    },
    systemsHit: { pilot: rounded(r.siege[0]), wings: rounded(r.siege[1]), batteries: rounded(r.siege[2]) },
    peak,
    attackers: worst,
    atlas: Math.round(b.atlas.integrity * 100),
  }
  assert.ok(worst <= 2)
  if (b.won) {
    assert.ok(r.siege[1] + r.siege[2] > 0)
    if (level === 1) {
      assert.ok(jump !== null && b.caps[1].jumped && !b.roster.hasBay(1))
      assert.equal(
        r.seals + b.caps[1].points.reduce((total, p) => total + (p.system === 'shield' ? p.seals : 0), 0),
        6,
      )
    }
    if (level === 4) assert.equal(r.seals, 9)
    assert.ok(b.fleet.shots.every((x) => x > 0))
  }
  return score
}
mkdirSync('artifacts', { recursive: true })
const data: ReturnType<typeof testFlight>[] = []
for (const seed of seeds) {
  for (const evade of compare && seed === seeds[0] ? [true, false] : [true]) {
    for (const branch of paths ? tree : [undefined])
      for (const level of levels)
        for (const ship of classes) {
          if (level === 1 && ship === 'gunship') continue
          const row = testFlight(level, ship, seed, evade, branch)
          data.push(row)
          console.log(
            seed,
            level,
            ship.padEnd(11),
            branch?.title ?? (evade ? 'active' : 'ignore'),
            row.phase,
            row.seconds + 's',
            row.losses + ' losses',
            row.incoming.ordnance + ' ordnance',
            row.breaks + ' breaks',
            row.seals + ' seals',
          )
        }
  }
}
writeFileSync(
  paths ? 'artifacts/talent-paths.json' : 'artifacts/balance.json',
  JSON.stringify(data, null, 2) + '\n',
)
const active = data.filter((t) => t.evade)
const summary = levels.map((level) => {
  const runs = active.filter((t) => t.level === level)
  const wins = runs.filter((t) => t.phase === 'won')
  const times = wins.map((r) => r.seconds)
  return {
    level,
    launched: runs.length,
    won: wins.length,
    inWindow: wins.filter((t) => t.fiveToTen).length,
    min: Math.min(...times),
    max: Math.max(...times),
    mean: mean(times),
    losses: mean(runs.map((t) => t.losses)),
    shieldBreaks: mean(runs.map((t) => t.breaks)),
    atlas: mean(runs.map((t) => t.atlas)),
  }
})
console.table(summary)
if (compare) {
  console.table(
    [true, false].map((evading) => {
      const group = data.filter((t) => t.evade === evading && t.seed === seeds[0])
      return {
        evading,
        runs: group.length,
        losses: mean(group.map((r) => r.losses)),
        ordnance: mean(group.map((r) => r.incoming.ordnance)),
        perMinute: mean(group.map((r) => (r.incoming.ordnance * 60) / Math.max(1, r.inFlight))),
        shaken: mean(group.map((r) => r.missilesShaken)),
        wrecked: group.filter((r) => r.phase !== 'won').length,
      }
    }),
  )
}
if (process.env.ENFORCE === '1') {
  assert.ok(
    active.every((r) => r.phase === 'won'),
    'Some active pilots did not reach the objective',
  )
  assert.ok(active.filter((r) => r.fiveToTen).length >= active.length * 0.8, 'Check mission duration spread')
}
