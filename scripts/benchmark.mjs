import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { run } from './harness.mjs'
import { traceFrames } from './frame-trace.mjs'

const width = Number(process.env.WIDTH || 1280),
  height = Number(process.env.HEIGHT || 720)
const duration = Number(process.env.BENCH_MS || 12000)
const engaged = process.env.ENGAGED === '1'
const levels = process.env.LEVEL === 'all' ? [1, 2, 3, 4] : [Number(process.env.LEVEL || 1)]
const stress = engaged || process.env.FLEET_STRESS === '1'
const samples = []
const number = (value) => Math.round(value * 100) / 100
const report = engaged
  ? 'artifacts/benchmark-engaged.json'
  : stress
    ? 'artifacts/benchmark-stress.json'
    : 'artifacts/benchmark.json'
const args = process.env.UNLIMITED === '1' ? ['--disable-frame-rate-limit', '--disable-gpu-vsync'] : []
await run(
  async ({ page, errors, warnings, snap, press, wait, button, checkCockpit, quality }) => {
    await quality(process.env.QUALITY || 'auto')
    await press('dev')
    for (const level of levels) {
      // Let the test pilot reach the main furball. Timings begin near the
      // first crossing of the two formations in each sector.
      const warmup = Number(process.env.WARM_MS || (engaged ? [0, 9200, 13500, 10400, 5450][level] : 4500))
      const kind = process.env.SHIP || ['', 'strike', 'gunship', 'bomber', 'strike'][level]
      assert.ok([1, 2, 3, 4].includes(level), 'LEVEL must be an unlocked sector number or all')
      assert.ok(['strike', 'gunship', 'bomber', 'interceptor'].includes(kind), 'Unknown airframe')
      assert.ok(level !== 1 || kind !== 'gunship', 'Gunships are unavailable in mission 1')
      await press('missions')
      await press('mission', level)
      await wait('hangar')
      await press('craft', kind)
      assert.equal((await snap()).ship, kind)
      await press('launch')
      await wait('flight')
      if (stress) {
        console.log('Synthetic stress test. Destroyed AI slots launch replacements on the same tick.')
        await page.evaluate((engaged) => {
          // Only the opt-in test fixture can access game. Keep combat, pilot
          // cooldowns, heavy reservations and heavy rebuilds intact. Run the
          // normal animation clock, with no manual rendering or time steps.
          const b = game.battle
          const pilot = engaged ? new window.TestPilot(b.player.kind) : null
          const step = b.tick.bind(b)
          b.tick = () => {
            if (pilot) pilot.fly(b)
            step()
            let pending = false
            for (const u of b.units) {
              if (u.active || u.reserved || u.player) continue
              u.respawn = 0
              pending = true
            }
            if (pending) b.roster.tick(0)
            b.roster.check()
          }
          game.manual = false
        }, engaged)
      } else assert.equal(await page.evaluate(() => typeof window.game), 'undefined')
      const start = await snap()
      const hudPixels = await checkCockpit()
      assert.ok(start.audio.state === 'running' && !start.audio.muted)
      // Coast toward the front line. Keep weapons and the complete HUD live.
      // Use the regular animation loop and controller in both modes.
      if (engaged) await page.waitForTimeout(warmup)
      else {
        await page.keyboard.down('KeyS')
        await page.keyboard.down('KeyJ')
        await page.keyboard.down('KeyK')
        await page.waitForTimeout(550)
        await page.keyboard.up('KeyS')
        await page.waitForTimeout(Math.min(1740, Math.max(100, warmup - 550)))
        // Keep the dreadnought's jump cinematic outside the timing sample.
        if (level === 1) await page.keyboard.up('KeyK')
        await page.waitForTimeout(Math.max(0, warmup - 2290))
      }
      const before = await snap()
      assert.equal(before.page, 'flight')
      const cold = await page.evaluate(() => riftwing.metrics())
      const finishTrace = process.env.TRACE_FRAMES === '1' ? await traceFrames(page) : null
      await page.evaluate(() => riftwing.resetMetrics())
      const startTime = performance.now()
      await page.waitForTimeout(Math.round(duration * 0.4))
      if (!engaged) {
        if (level !== 1) await page.keyboard.press('KeyF')
        else await page.keyboard.press('KeyT')
        if (kind === 'gunship') await page.keyboard.press('KeyR')
      }
      await page.waitForTimeout(Math.round(duration * 0.6))
      const wall = performance.now() - startTime
      const m = await page.evaluate(() => riftwing.metrics())
      const end = await snap()
      const rendererTrace = await finishTrace?.()
      await page.keyboard.up('KeyJ')
      await page.keyboard.up('KeyK')
      const check = await page.evaluate(() => riftwing.check())
      assert.deepEqual(errors, [])
      assert.deepEqual(check, { contextLost: false, slotsValid: true, webglError: 0 })
      for (const team of start.battle.team) {
        assert.equal(team.slots, 20)
        assert.equal(team.active, 20)
      }
      assert.equal(Math.max(cold.peak.slots, m.peak.slots), 40)
      assert.ok(m.peak.slots <= 40 && m.load.meanSlots <= 40)
      assert.ok(m.peak.projectiles > 0)
      assert.ok(m.frames > 0)
      if (stress) {
        assert.equal(m.load.fullFleetFrames, m.frames)
        assert.equal(m.load.meanSlots, 40)
        assert.equal(end.page, 'flight')
        assert.equal(end.battle.phase, 'combat')
      }
      const seconds = wall * 0.001
      const reported = {
        level,
        kind,
        sameTickReplacements: stress,
        activePilot: engaged,
        combat: {
          at: before.battle.time,
          until: end.battle.time,
          shots: m.peak.projectiles,
          flightLosses: end.battle.record.deaths,
          kills: end.battle.record.kills,
          incoming: end.battle.telemetry.incoming,
        },
        hudPixels,
        viewport: [width, height],
        wallSeconds: seconds,
        adapter: end.device.gpu,
        software: end.device.software,
        vsync: args.length === 0,
        startResolution: [before.device.width, before.device.height],
        endResolution: [end.device.width, end.device.height],
        quality: end.device.quality,
        activeSlots: Math.max(cold.peak.slots, m.peak.slots),
        audioCues: end.audio.total - before.audio.total,
        phases: [before.battle.phase, end.battle.phase],
        cold,
        measured: m,
        rendererTrace,
        warnings: [...warnings],
        coverage: m.milliseconds / wall,
        passes:
          m.fps >= 59 &&
          m.intervalMs.p95 <= 18.5 &&
          m.milliseconds / wall >= 0.95 &&
          m.milliseconds / wall <= 1.05,
      }
      samples.push(reported)
      console.log(reported.adapter)
      console.table([
        {
          mission: level,
          ship: kind,
          frames: m.frames,
          seconds: number(m.milliseconds * 0.001),
          fps: number(m.fps),
          'p50 ms': number(m.intervalMs.median),
          'p95 ms': number(m.intervalMs.p95),
          'p99 ms': number(m.intervalMs.p99),
          'p95 CPU': number(m.cpuMs.p95),
          'mean slots': number(m.load.meanSlots),
          'peak slots': reported.activeSlots,
          'peak shots': m.peak.projectiles,
          draws: m.peak.calls,
          viewport: width + '×' + height,
          render: reported.endResolution.join('×'),
        },
      ])
      if (!reported.passes)
        console.warn('Below the 60 Hz pacing target. See ' + report + ' for the distribution.')
      if (level !== levels.at(-1)) {
        await page.keyboard.press('KeyP')
        await wait('pause')
        await press('leave')
        await button('home').click()
        await wait('home')
        if (stress) await page.evaluate(() => (game.manual = true))
      }
    }
    writeFileSync(report, JSON.stringify(samples, null, 2) + '\n')
    if (process.env.STRICT_FPS === '1')
      assert.ok(
        samples.every((s) => s.passes),
        'One or more framesets missed the 60 Hz target',
      )
  },
  { manual: stress, width, height, args },
)
