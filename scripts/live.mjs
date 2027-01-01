import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { run } from './harness.mjs'

// A wall-clock acceptance flight. Use only user inputs and read-only
// telemetry. No injected pilot, manual clock or writes to the simulation.
const width = 1280,
  height = 720
const debug = process.env.TRACE_LIVE === '1'
const stick = process.env.STEERING === 'stick'
const full = process.argv.includes('--campaign')
const clamp = (v, max) => Math.max(-max, Math.min(max, v))
const ships = ['', 'strike', 'gunship', 'bomber', 'bomber']
const plannedBuild = [
  [],
  ['cascade'],
  ['cascade', 'swarm', 'breach', 'link'],
  ['skim', 'drift', 'reflect', 'revive'],
  ['cascade', 'swarm', 'breach', 'rail'],
]
const reports = []
const prefix = stick ? 'artifacts/wall-stick-' : 'artifacts/wall-'
const checkpoint = prefix + 'checkpoint.json'

async function equip({ press, button, wait, snap }, level) {
  await wait('hangar')
  const s = await snap()
  assert.ok(!s.dev && s.save.unlocked === level)
  assert.equal(await button('craft', 'gunship').isDisabled(), level === 1)
  if (level === 2) assert.equal(s.ship, 'gunship')
  await press('craft', ships[level])
  if (!full) return
  // Spend only talent points actually earned. A build is carried between
  // sectors, so this also tests the effects outside the fixed-step harness.
  await press('talents')
  for (const id of plannedBuild[level]) {
    await press('perk', id)
    if (await button('buy').isDisabled()) continue
    await press('buy')
  }
  await press('back')
  await wait('hangar')
  console.log('Launch', level, ships[level], (await snap()).loadout.join(' '))
}

async function fly(ctx, level) {
  const { page, snap, press, errors, wait } = ctx
  await equip(ctx, level)
  await page.mouse.move(width / 2, height / 2)
  await page.keyboard.press('Enter')
  await wait('flight')
  const began = performance.now()
  const held = new Set()
  const hold = async (key, on) => {
    if (!!on === held.has(key)) return
    const mouse = key === 'left' || key === 'right'
    if (on) {
      held.add(key)
      if (mouse) await page.mouse.down({ button: key })
      else await page.keyboard.down(key)
    } else {
      held.delete(key)
      if (mouse) await page.mouse.up({ button: key })
      else await page.keyboard.up(key)
    }
  }
  const release = async () => {
    for (const key of held) await hold(key, false)
  }
  const key = (code) => page.keyboard.press(code)
  let mx = width / 2,
    my = height / 2
  const phases = new Set()
  let count = 0,
    locks = 0,
    last = '',
    status = '',
    nextPrint = 0,
    respawns = 0,
    detours = 0
  let evadingUntil = 0,
    lastEscaped = 0,
    nextStatus = 60
  let blockedAt = 0,
    flankUntil = 0,
    prior
  let steering = ''
  let peak = 0,
    attackers = 0
  const seconds = () => (performance.now() - began) * 0.001
  while (seconds() < 930) {
    const s = await snap(),
      b = s.battle,
      p = b.player,
      t = p.guidance
    const step = s.page + ' / ' + b.phase + ' / ' + b.objective
    if (last !== step) {
      last = step
      console.log(seconds().toFixed(1) + 's', step, s.steering)
    }
    phases.add(b.phase)
    if (b.time >= nextStatus) {
      console.log(
        'T+' + Math.round(b.time),
        p.kind,
        p.target,
        Math.round(t?.range ?? 0) + 'm',
        'H/S',
        Math.round(p.hp) + '/' + Math.round(p.shield),
        'Atlas',
        Math.round((100 * b.capitals[0].hull) / b.capitals[0].maxHull) + '%',
        'Allied/pilot damage',
        Math.round(b.telemetry.systems[1] + b.telemetry.systems[2]) +
          '/' +
          Math.round(b.telemetry.systems[0]),
        'Losses',
        b.record.deaths,
      )
      nextStatus += 60
    }
    if (s.page === 'outcome') break
    if (b.phase !== 'combat' || !p.alive) {
      await release()
      if (s.page === 'hangar' && !p.alive && !p.respawn) {
        await press('craft', 'bomber')
        mx = width / 2
        my = height / 2
        await page.mouse.move(mx, my)
        await key('Enter')
        await wait('flight')
        respawns++
      }
      await page.waitForTimeout(90)
      continue
    }
    steering = s.steering
    if (stick) assert.equal(steering, 'stick')
    assert.equal(s.page, 'flight')
    assert.ok(b.team[1].attackers <= 2)
    for (const side of b.team) {
      assert.equal(side.slots, 20)
      assert.ok(side.active <= 20 && side.counts.gunship <= 1)
    }
    peak = Math.max(peak, b.projectiles)
    attackers = Math.max(attackers, b.team[1].attackers)
    if (
      b.order === 'auto' ||
      (level === 2 && b.order === 'focus' && b.capitals[0].shield < 0.39 * b.capitals[0].maxShield)
    )
      await key('KeyC')
    if (!t) {
      await release()
      await key('KeyH')
      await page.waitForTimeout(90)
      continue
    }
    if (prior !== t.id) {
      blockedAt = flankUntil = 0
      prior = t.id
    }
    if (t.blocked && !t.flank) {
      if (!blockedAt) blockedAt = b.time
    } else blockedAt = 0
    if (blockedAt && b.time - blockedAt > 2.5) {
      flankUntil = b.time + 1.55
      blockedAt = 0
    }
    // A blue flank marker is a steering cue, never a firing solution.
    const aim = t.flank ?? t
    if (p.collisionETA !== null && p.collisionETA > 0 && p.collisionETA < 1.42 && b.time > lastEscaped) {
      evadingUntil = b.time + 1.42
      lastEscaped = b.time + 2.2
    }
    const evasive = b.time < evadingUntil
    const flank = !!t.flank || b.time < flankUntil || evasive
    if (flank) detours++
    const right = aim.forward < 0 && Math.abs(aim.right) + Math.abs(aim.up) < 0.15 ? 0.8 : aim.right
    const up = evasive ? 0.85 : flank && !t.flank ? 0.54 : aim.up
    const dist = t.range
    const power = evasive ? 0.3 : flank ? 1 : dist > 1130 ? 0.87 : dist > 650 ? 0.61 : dist < 310 ? 0 : 0.27
    await hold('KeyS', p.throttle > power + 0.022)
    await hold('KeyW', p.throttle < power - 0.022)
    await hold('Space', evasive || aim.forward < 0.58)
    await hold('ShiftLeft', !evasive && aim.forward > 0.89 && aim.range > 1480)
    if (s.steering === 'stick') {
      const motion = (d) =>
        clamp(Math.sign(d) * (0.052 + Math.abs(d * 4.2) ** (1 / 1.29)), 1.15) * height * 0.255
      mx = width / 2 + motion(right)
      my = height / 2 - motion(up)
    } else {
      const coarseX = Math.abs(right) > 0.27,
        coarseY = Math.abs(up) > 0.27
      await hold('ArrowLeft', coarseX && right < 0)
      await hold('ArrowRight', coarseX && right > 0)
      await hold('ArrowUp', coarseY && up > 0)
      await hold('ArrowDown', coarseY && up < 0)
      const motion = (d) => Math.round((clamp(d, 0.23) * 0.34) / 0.00389)
      mx += coarseX ? 0 : motion(right)
      my -= coarseY ? 0 : motion(up)
    }
    await page.mouse.move(mx, my)
    const firing = t.forward > 0.994 && !flank && dist < 1780
    const ready = p.lock >= 1 && !flank && t.forward > 0.985 && dist < (p.kind === 'bomber' ? 2120 : 1650)
    if (ready) locks++
    await hold('left', firing)
    await hold('right', ready)
    if (p.kind === 'gunship') {
      const slide = flank || dist > 1250 ? 0 : Math.sin(b.time * 0.51)
      await hold('KeyA', slide < -0.25)
      await hold('KeyD', slide > 0.25)
      if (p.special <= 0 && (p.shield < 540 || b.support?.critical)) await key('KeyF')
      if (p.pulse <= 0 && p.ammo <= 4) await key('KeyR')
    } else if (ready && p.special <= 0 && dist < (p.kind === 'bomber' ? 694 : 1170)) await key('KeyF')
    if (
      ((p.incoming && p.missileETA < 0.73) ||
        (b.encounter.pulseETA !== null && b.encounter.pulseETA < 0.44)) &&
      p.evade <= 0
    )
      await key('KeyE')
    if (debug && (nextPrint <= b.time || status !== p.target)) {
      nextPrint = b.time + 0.56
      status = p.target
      console.log(
        b.time.toFixed(2),
        p.target,
        t.id,
        Math.round(dist),
        'XYZ',
        ...[aim.right, aim.up, aim.forward].map((n) => n.toFixed(3)),
        flank ? 'flank' : t.blocked ? 'blocked' : 'clear',
        p.lock.toFixed(2),
        Math.round(p.speed),
        Math.round(mx),
        Math.round(my),
        b.capitals.map((c) => Math.floor(c.shield)),
      )
    }
    count++
    await page.waitForTimeout(43)
  }
  await release()
  const result = await snap()
  if (full && result.battle.won)
    writeFileSync(
      checkpoint,
      JSON.stringify({ format: 'riftwing-campaign', version: 1, progress: result.save }, null, 2),
    )
  const checks = await page.evaluate(() => riftwing.check())
  assert.deepEqual(checks, { contextLost: false, slotsValid: true, webglError: 0 })
  assert.deepEqual(errors, [])
  assert.ok(locks > 0 && count > 20)
  assert.deepEqual(
    [...phases],
    level === 1 ? ['combat', 'warp', 'finale', 'won'] : ['combat', 'finale', 'won'],
  )
  assert.equal(result.page, 'outcome')
  assert.equal(result.save.unlocked, Math.min(4, level + 1))
  assert.equal(result.save.cleared, level === 4)
  assert.ok(result.battle.telemetry.systems[0] > 0)
  assert.ok(result.battle.telemetry.systems[1] + result.battle.telemetry.systems[2] > 0)
  if (level === 1 || level === 4) assert.ok(result.battle.telemetry.seals >= (level === 4 ? 9 : 6))
  assert.ok(result.battle.capitals[0].active)
  const report = {
    level,
    ship: ships[level],
    seconds: seconds(),
    steering,
    samples: count,
    locks,
    detours,
    respawns,
    peak,
    attackers,
    record: result.battle.record,
    elapsed: result.battle.time,
    telemetry: result.battle.telemetry,
    cover: result.battle.cover,
    talents: result.save.talents,
    loadout: result.loadout,
  }
  reports.push(report)
  writeFileSync(prefix + 'sector-' + level + '.json', JSON.stringify(report, null, 2))
  console.log(
    count,
    'input samples,',
    locks,
    'guided attack samples,',
    detours,
    'flanking samples,',
    report.record.systems,
    'systems destroyed.',
    result.save.cleared ? 'Victory!' : 'Unlocked sector ' + result.save.unlocked,
  )
}
await run(
  async (ctx) => {
    const { page, press, wait, snap } = ctx
    assert.equal(await page.evaluate(() => typeof window.game), 'undefined')
    if (stick) {
      await press('settings')
      await page.locator('[data-key="controls"]').click()
      await press('back')
    }
    let first = 1
    if (full && process.env.RESUME === '1') {
      const buffer = readFileSync(checkpoint)
      const { progress } = JSON.parse(buffer)
      assert.ok(!progress.cleared)
      await press('missions')
      await press('logbook')
      const pending = page.waitForEvent('filechooser')
      await press('import')
      await (await pending).setFiles({ name: 'campaign.json', mimeType: 'application/json', buffer })
      await wait('restore')
      await press('restore')
      await wait('logbook')
      assert.deepEqual((await snap()).save, progress)
      first = progress.unlocked
      await press('back')
      await press('back')
      await wait('home')
    }
    await press('start')
    for (let i = first; i <= (full ? 4 : 1); i++) {
      if (i > first) await press('next')
      await fly(ctx, i)
    }
    const after = await snap()
    await page.reload()
    await wait('home')
    assert.deepEqual((await snap()).save, after.save)
    const file = (full ? 'live-campaign' : 'live') + (stick ? '-stick' : '')
    writeFileSync(
      'artifacts/' + file + '.json',
      JSON.stringify({ reports, errors: ctx.errors, warnings: ctx.warnings }, null, 2) + '\n',
    )
  },
  { manual: false, width, height },
)
