import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { verifyBackup, verifySessionSave } from './backup.mjs'
import { lifecycle } from './lifecycle.mjs'
import { run } from './harness.mjs'
import { inspectFleet } from './recon.mjs'

const ship = ['', 'interceptor', 'gunship', 'strike', 'bomber']
const campaign = []
const start = Date.now()
const progress = (...args) => console.log(((Date.now() - start) * 0.001).toFixed(1) + 's', ...args)
function checkFleet(snapshot) {
  const b = snapshot.battle
  assert.equal(b.phase, 'combat')
  for (const [i, team] of b.team.entries()) {
    assert.equal(team.slots, 20)
    assert.equal(team.active, 20)
    const gun = Number(i === 1 ? snapshot.level >= 2 : b.player.kind === 'gunship')
    assert.equal(team.counts.gunship, gun)
    const ships = Object.values(team.counts).reduce((a, b) => a + b)
    assert.equal(ships, 20 - 2 * gun)
  }
}

// The main campaign has no damage shortcuts. Each physics tick is stepped
// from real launch, through the same input fields used by the human pilot.
async function mission({ page, frame, press, wait, snap, button, checkCockpit }, level) {
  await wait('hangar')
  let state = await snap()
  assert.equal(state.level, level)
  assert.equal(state.dev, false)
  assert.equal(state.save.unlocked, level)
  assert.equal(await button('craft', 'gunship').isDisabled(), level === 1)
  if (level === 2) {
    assert.equal(state.ship, 'gunship')
    assert.ok(await page.locator('.commissioned').isVisible())
    assert.ok(await page.locator('.unlock').isVisible())
  }
  if (state.ship !== ship[level]) await press('craft', ship[level])
  await frame('hangar-' + level)
  await inspectFleet({ page, frame, wait, press, snap }, level)
  if (level === 1) {
    await press('talents')
    await frame('tree')
    await press('perk', 'cascade')
    await press('buy')
    assert.deepEqual((await snap()).save.talents, ['cascade'])
    await press('reset')
    assert.deepEqual((await snap()).save.talents, [])
    await press('back')
  }
  if (level === 2) {
    await press('talents')
    for (const id of ['cascade', 'swarm', 'link']) {
      await press('perk', id)
      await press('buy')
    }
    assert.equal(await page.locator('.trained').count(), 2)
    assert.equal(await page.locator('.standby').count(), 1)
    const balance = await page.locator('.balance strong').textContent()
    await press('perk', 'cascade')
    await frame('talent-loadout')
    await press('buy')
    assert.equal(await page.locator('.balance strong').textContent(), balance)
    assert.deepEqual((await snap()).save.equipped, ['cascade', 'swarm'])
    await press('reset')
    assert.equal((await snap()).save.equipped, undefined)
    await press('back')
  }
  await press('launch')
  await wait('flight')
  state = await snap()
  checkFleet(state)
  assert.equal(state.battle.player.kind, ship[level])
  await frame('launch-' + level)
  const { device } = await snap()
  assert.equal(device.quality, process.env.QUALITY || 'auto')
  if (device.quality === 'high' || device.quality === 'ultra') assert.equal(device.lite, false)
  progress(
    'Flight renderer',
    device.quality,
    device.width + 'x' + device.height,
    device.lite ? 'lite' : 'full',
  )
  await checkCockpit()
  progress('Launched', level, ship[level], state.battle.pilots, 'ships')
  await page.evaluate((kind) => {
    window.testPilot = new TestPilot(kind, true)
    window.historyTest = {
      phases: [],
      orders: [],
      maxAttackers: 0,
      maxShots: 0,
      cap: game.battle.ai.limit,
      steps: 0,
      trench: false,
    }
  }, ship[level])

  let name = '',
    duels = 0,
    redeploys = 0,
    done = false
  for (let i = 0; i < 240 && !done; i++) {
    const event = await page.evaluate(() => {
      const b = game.battle,
        h = historyTest
      const phase = b.phase
      const bonus = b.bonus
      const inside = h.trench
      const open = b.caps[1].coreOpen
      const start = b.time
      for (let j = 0; j < 300 && b.live; j++) {
        if (b.controlsEnabled) testPilot.fly(b)
        game.step(false)
        b.roster.check()
        const n = b.ai.assigned(b.player)
        if (n > b.ai.limit) throw Error('Player over-allocated ' + n)
        h.maxAttackers = Math.max(h.maxAttackers, n)
        h.maxShots = Math.max(h.maxShots, b.ordnance.active.length)
        h.steps++
        if (h.phases.at(-1) !== b.phase) h.phases.push(b.phase)
        if (h.orders.at(-1) !== b.primary) h.orders.push(b.primary)
        if (!Number.isFinite(b.player.p.lengthSq())) throw Error('Non-finite position')
        if (b.level === 3 && b.enemy.coreOpen && b.encounter.sheltered) h.trench = true
        if (b.phase !== phase || b.caps[1].coreOpen !== open || h.trench !== inside || b.bonus !== bonus)
          break
        if (b.level <= 2 && start < 0.5 && b.time > 1.33) break
        if (b.inHangar && b.player.respawn <= 0) break
        if (b.phase === 'warp' || b.phase === 'finale') {
          if (j >= 76) break
        } else if (start < 1 && b.time > 2.4) break
      }
      return {
        bonus: b.bonus !== bonus,
        inside: h.trench !== inside,
        time: b.time,
        phase: b.phase,
        elapsed: b.elapsed,
        dock: b.inHangar,
        respawn: b.player.respawn,
        handoff: phase === 'warp' && b.phase === 'combat',
        jumped: b.caps[1].jumped,
        active: b.caps[1].active,
        open: b.caps[1].coreOpen,
        newCore: !open && b.caps[1].coreOpen,
      }
    })
    name = ''
    if (event.phase === 'warp') {
      assert.equal(level, 1)
      const [, flagship, corvette] = (await snap()).battle.capitals
      assert.equal(flagship.shield, 0)
      assert.ok(corvette.holding && corvette.active)
      if (event.elapsed > 2 && event.elapsed < 3) name = 'jump-charge'
      if (event.elapsed > 3.8) {
        assert.ok(event.jumped && !event.active && !flagship.visible)
        name = 'jump-exit'
      }
    } else if (event.phase === 'finale') {
      if (event.elapsed > 2.4 && event.elapsed < 4.1) name = 'detonation-' + level
    } else if (event.phase === 'combat') {
      if (event.handoff) {
        const { encounter, capitals } = (await snap()).battle
        assert.equal(level, 1)
        assert.ok(capitals[1].jumped && !capitals[2].holding)
        assert.ok(encounter.siegeTime > 10 && encounter.siegeTime <= 10.5)
        name = 'siege-clock'
      }
      if (event.dock) {
        if (event.respawn > 0) continue
        await wait('hangar')
        const next = await page.evaluate(() => testPilot.relaunch(game.battle))
        await press('craft', next)
        await press('launch')
        await wait('flight')
        redeploys++
        continue
      }
      if (duels === 0) name = 'battle-' + level
      if (event.newCore) name = 'core-' + level
      if (event.inside) name = 'trench-entry'
      if (event.bonus) name = 'bonus-' + level
      duels++
    } else done = true
    if (name || event.phase !== 'combat' || duels % 3 === 0) await frame(name, 0.09)
  }
  await wait('outcome')
  const result = await snap()
  const history = await page.evaluate(() => historyTest)
  const end = result.battle
  assert.ok(end.won && end.phase === 'won')
  assert.ok(end.bonus && end.decorated, 'Pilot must obtain the optional objective in sector ' + level)
  if (level === 1) assert.ok(end.record.aces > 0)
  if (level === 2) assert.ok(end.record.gunships > 0)
  if (level === 3) assert.ok(history.trench && end.encounter.trenchRun)
  if (level === 4) assert.equal(end.capitals[2].active, false)
  assert.equal(end.objective, 'Target destroyed')
  assert.equal(result.save.cleared, level === 4)
  assert.equal(result.save.unlocked, Math.min(4, level + 1))
  assert.ok(result.save.results[level].systems > 0)
  assert.ok(end.capitals[0].active)
  assert.ok(history.phases.includes('finale'))
  assert.ok(history.maxShots > 0)
  assert.equal(history.phases.includes('warp'), level === 1)
  if (level === 1) {
    assert.ok(history.orders.includes('Destroy the blockade corvette'))
    assert.ok(end.capitals[1].jumped && !end.capitals[2].active)
  }
  if (level === 2) assert.ok(!end.capitals[1].active && !end.capitals[2].active)
  if (level >= 3) assert.ok(end.capitals[1].coreOpen && !end.capitals[1].active && !end.capitals[1].jumped)
  assert.equal(
    await page
      .locator('h1')
      .innerText()
      .then((t) => t.trim().toLowerCase()),
    level === 4 ? 'victory' : 'mission clear',
  )
  await frame('result-' + level)
  assert.ok(end.telemetry.systems[1] > 0, 'AI pilots contributed')
  assert.ok(end.telemetry.incoming.some((value) => value > 0))
  if (level === 1) {
    assert.equal(
      end.telemetry.seals +
        end.capitals[1].systems.reduce((total, p) => total + (p.kind === 'shield' ? p.seals : 0), 0),
      6,
    )
    assert.equal(end.team[1].bays, 0)
  }
  if (level === 4) assert.equal(end.telemetry.seals, 9)
  assert.ok(end.fleet.fired.every((n) => n > 0))
  await press('recorder')
  await wait('recorder')
  const instant = page.locator('#instant')
  const finish = await instant.textContent()
  assert.notEqual(finish, '00:00')
  await page.keyboard.press('ArrowLeft')
  assert.notEqual(await instant.textContent(), finish)
  await page.locator('#replay').evaluate((range) => {
    range.valueAsNumber = Math.round(range.max * 0.574)
    range.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await frame('recorder-' + level)
  const tally = end.telemetry.weapons.reduce((sum, n) => sum + n, 0)
  assert.ok(Math.abs(tally - end.telemetry.systems[0]) < 1, 'Weapon ledger totals match hardpoint hits')
  assert.ok(end.telemetry.guided <= end.telemetry.releases)
  const savedTime = await instant.textContent()
  await press('chart', 'weapons')
  assert.ok(await page.locator('[data-chart="weapons"]').isVisible())
  assert.equal(await instant.textContent(), savedTime)
  await frame('weapons-' + level)
  await page.keyboard.press('KeyQ')
  assert.ok(await page.locator('[data-chart="fleet"]').isVisible())
  if (level === 1) {
    const size = page.viewportSize()
    await page.setViewportSize({ width: 390, height: 844 })
    await frame('recorder-phone')
    await page.setViewportSize(size)
  }
  await page.keyboard.press('KeyI')
  await wait('outcome')
  assert.deepEqual((await snap()).save, result.save)
  campaign.push({
    level,
    ship: ship[level],
    redeploys,
    ...history,
    record: end.record,
    telemetry: end.telemetry,
    decorated: end.decorated,
  })
  progress(
    'Cleared',
    level,
    Math.round(end.time) + 's',
    end.record.systems + ' systems',
    end.record.kills + ' kills',
    end.record.carrier + '% Atlas',
    history.maxShots + ' simultaneous projectiles',
  )
  if (level < 4) await press('next')
}

async function campaignRun(ctx) {
  const { page, snap, frame, wait, button, press } = ctx
  await ctx.quality(process.env.QUALITY || 'auto')
  const first = await snap()
  progress(first.device.gpu)
  assert.equal(first.save.unlocked, 1)
  await frame('title')
  await press('controls')
  await frame('controls')
  for (const id of ['controller', 'touch', 'tactics', 'keyboard']) {
    await press('guide', id)
    if (id === 'tactics') {
      assert.equal(await page.locator('.training-plate').count(), 3)
      await frame('tactics')
    }
  }
  await press('settings')
  await frame('settings')
  await press('back')
  await wait('controls')
  await press('back')
  await wait('home')
  await press('missions')
  assert.ok(await button('mission', 4).isDisabled())
  await frame('mission-select')
  await page.keyboard.press('F9')
  assert.equal((await snap()).dev, true)
  assert.ok(await button('mission', 4).isEnabled())
  await frame('free-select')
  await press('dev')
  assert.ok(await button('mission', 4).isDisabled())
  await press('back')
  await press('start')
  for (const level of [1, 2, 3, 4]) await mission(ctx, level)
  await press('missions')
  await frame('all-cleared')
  const end = await snap()
  assert.equal(end.audio.status, 'ready')
  assert.deepEqual(end.audio.clips.sort(), [
    'armory',
    'assault',
    'comms',
    'control',
    'detonations',
    'impact',
    'wing',
  ])
  assert.ok(end.audio.total >= 10)
  assert.equal(end.save.cleared, true)
  assert.deepEqual(end.save.ribbons, [1, 2, 3, 4])
  assert.equal(Object.keys(end.save.results).length, 4)
  await page.reload()
  await wait('home')
  const restored = await snap()
  assert.deepEqual(restored.save, end.save)
  progress('Victory and reload confirmed')
  await verifyBackup(ctx, restored.save)
  progress('Campaign download, cancel, import and reload confirmed')
  await press('missions')
  await press('mission', 2)
  await wait('hangar')
  await press('craft', 'gunship')
  assert.equal(await page.locator('.commissioned, .unlock').count(), 0)
  await press('back')
  await wait('missions')
  await press('back')
  await wait('home')
}
await run(async (ctx) => {
  await campaignRun(ctx)
  await lifecycle(ctx)
  await verifySessionSave(ctx)
  progress('Transfers with browser storage disabled passed')
  const result = { campaign, errors: ctx.errors, warnings: ctx.warnings }
  writeFileSync('artifacts/campaign.json', JSON.stringify(result, null, 2) + '\n')
  progress('All browser checks passed.', ctx.errors.length, 'errors.')
})
