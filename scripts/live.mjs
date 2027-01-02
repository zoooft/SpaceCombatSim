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
  let nextFight = 11,
    dogfightUntil = 0,
    nextSystem = 0,
    switchClass = '',
    lostHangar = null
  const steeringLog = { ace: 0, defense: 0, exit: 0, attack: 0, threat: 0, inside: 0, release: 0, support: 0 }
  const deployments = [ships[level]]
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
    if (!b.team[1].bays) {
      if (lostHangar === null) lostHangar = b.team[1].launches
      assert.equal(b.team[1].launches, lostHangar, 'No reinforcements without a live launch bay')
    }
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
        const choice =
          switchClass ||
          (level === 1 ? 'strike' : level === 2 && b.team[0].gunshipWait <= 0 ? 'gunship' : 'bomber')
        deployments.push(choice)
        await press('craft', choice)
        switchClass = ''
        dogfightUntil = flankUntil = evadingUntil = 0
        nextFight = b.time + 8
        nextSystem = b.time
        prior = undefined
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
    const home = b.capitals[0]
    if (
      b.order === 'auto' ||
      (b.order === 'focus' &&
        (home.shield < home.maxShield * (level === 2 ? 0.39 : 0.22) || home.generators < 2))
    )
      await key('KeyC')
    const fighter = p.kind === 'strike' || p.kind === 'interceptor'
    const hunting = b.time < dogfightUntil
    const abandon = t?.sealed && !b.finishField
    const underAttack = p.nearAttackers.length > 0
    const jammed = level === 4 && t?.sealed && t.id === b.objectiveId && p.target === 'core'
    if (jammed && !fighter && b.team[1].active && b.capitals[1].coreOpen) {
      // A sealed reactor is a cue to protect the siege wing. Dock with
      // ordinary inputs, then switch to a fighter for the final screen.
      switchClass = 'strike'
      await release()
      await hold('KeyG', true)
      await page.waitForTimeout(1960)
      await hold('KeyG', false)
      continue
    }
    const hunt =
      fighter &&
      (jammed || (!b.finishField && b.time >= nextFight && (b.cover.talon || underAttack || abandon)))
    let redirect = ''
    if (hunt && !hunting && b.team[1].active) {
      dogfightUntil = b.time + (b.cover.talon ? 15 : 10)
      nextFight = dogfightUntil + 15
      redirect = b.cover.talon ? 'KeyX' : 'KeyT'
    } else if (t?.type === 'craft' && (!hunting || (t.range > 2810 && !p.targetElite))) {
      redirect = 'KeyY'
      dogfightUntil = 0
    } else if (!t || (abandon && t.id !== b.objectiveId)) {
      redirect = 'KeyY'
    } else if (
      b.time > nextSystem &&
      t.type === 'system' &&
      !hunting &&
      p.target !== 'core' &&
      !b.finishField
    ) {
      if (p.flak && p.target !== 'defense' && p.lock < 0.69 && t.range > 449) {
        redirect = 'KeyH'
        nextSystem = b.time + 4
      } else if (
        t.id !== b.objectiveId &&
        !t.required &&
        p.target !== 'bridge' &&
        (t.range > 1690 || t.blocked)
      ) {
        redirect = 'KeyY'
      }
    }
    if (redirect) {
      await release()
      await key(redirect)
      await page.waitForTimeout(76)
      continue
    }
    if (p.inside !== null) steeringLog.inside++
    if (t.flank?.exiting) steeringLog.exit++
    if (underAttack) steeringLog.threat++
    if (p.targetElite || p.targetAce) steeringLog.ace++
    if (p.target === 'defense') steeringLog.defense++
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
    const right = evasive
      ? 0.145
      : aim.forward < 0 && Math.abs(aim.right) + Math.abs(aim.up) < 0.15
        ? 0.8
        : aim.right
    const up = evasive ? 0.85 : flank && !t.flank ? 0.54 : aim.up
    const dist = t.range
    const power = evasive
      ? 0.52
      : flank
        ? 1
        : t.type === 'craft'
          ? dist < 265
            ? 0.21
            : dist < 672
              ? 0.69
              : 1
          : dist > 990
            ? 0.94
            : dist > 650
              ? 0.61
              : dist < 310
                ? 0.015
                : 0.31
    await hold('KeyS', p.throttle > power + 0.022)
    await hold('KeyW', p.throttle < power - 0.022)
    await hold('Space', evasive || aim.forward < 0.58)
    await hold(
      'ShiftLeft',
      !evasive && aim.forward > 0.89 && aim.range > (t.flank ? 905 : t.type === 'craft' ? 1000 : 1260),
    )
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
    const armor = t.sealed && !t.external
    const finishing = level === 1 && t.carrier === 1 && t.external && b.finishField
    const effective = finishing ? t.fieldRange : dist
    const firing =
      t.forward > 0.994 &&
      !flank &&
      !armor &&
      (!t.blocked || finishing) &&
      effective < (p.kind === 'bomber' ? 1460 : p.kind === 'gunship' ? 1640 : 1550)
    const mark = b.bombs
    const ballistic = (mark?.impact === t.id && !mark.field) || (finishing && mark?.field)
    const ready =
      p.lock === 1 &&
      !flank &&
      t.forward > 0.972 &&
      !armor &&
      (p.kind === 'bomber' ? dist <= 1060 && ballistic : dist <= 1650)
    if (ready) {
      locks++
      if (p.ammo && !p.secondaryCd) steeringLog.release++
    }
    if (firing) steeringLog.attack++
    await hold('left', firing)
    await hold('right', ready)
    if (p.kind === 'gunship') {
      const slide = flank || dist > 1250 ? 0 : Math.sin(b.time * 0.51)
      await hold('KeyA', slide < -0.25)
      await hold('KeyD', slide > 0.25)
      if (p.special <= 0 && (p.shield < 540 || b.support?.critical)) {
        steeringLog.support++
        await key('KeyF')
      }
      if (p.pulse <= 0 && p.ammo <= 4) await key('KeyR')
    } else if (ready && p.special <= 0 && dist < (p.kind === 'bomber' ? 814 : 1170)) await key('KeyF')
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
  if (level === 1) {
    assert.ok(result.battle.capitals[1].jumped && !result.battle.capitals[1].shield)
    assert.equal(result.battle.team[1].bays, 0)
  }
  if (level === 4) assert.equal(result.battle.telemetry.seals, 9)
  assert.ok(result.battle.fleet.fired.every((n) => n > 0))
  assert.ok(result.battle.capitals[0].active)
  const report = {
    level,
    ship: ships[level],
    seconds: seconds(),
    steering,
    samples: count,
    deployments,
    steeringLog,
    launches: result.battle.team.map((t) => t.launches),
    broadsides: result.battle.fleet.fired,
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
