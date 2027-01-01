import assert from 'node:assert/strict'
import { run } from './harness.mjs'

// Live acceptance flight. Use only user inputs and read-only telemetry.
// There is no injection, manual clock, forced outcome or direct mutation.
const width = 1280,
  height = 720
const debug = process.env.TRACE_LIVE === '1'
const stick = process.env.STEERING === 'stick'
const clamp = (v, max) => Math.max(-max, Math.min(max, v))

await run(
  async ({ page, press, wait, snap, errors, button }) => {
    assert.equal(await page.evaluate(() => typeof window.game), 'undefined')
    if (stick) {
      await press('settings')
      await page.locator('[data-key="controls"]').click()
      await press('back')
    }
    await press('start')
    await wait('hangar')
    await press('craft', 'strike')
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
    const key = async (code) => page.keyboard.press(code)
    let mx = width / 2,
      my = height / 2
    const phases = new Set()
    let count = 0,
      locks = 0,
      last = '',
      status = '',
      wasWarp = false
    let nextPrint = 0
    let blockedAt = 0,
      flankUntil = 0
    while (performance.now() - began < 125000) {
      const s = await snap(),
        b = s.battle
      const p = b.player,
        t = p.guidance
      if (stick) assert.equal(s.steering, 'stick')
      const step = s.page + ' / ' + b.phase + ' / ' + b.objective
      if (last !== step) {
        last = step
        console.log(((performance.now() - began) * 0.001).toFixed(1) + 's', step, s.steering)
      }
      phases.add(b.phase)
      if (s.page === 'outcome') break
      if (b.phase !== 'combat' || !p.alive) {
        await release()
        wasWarp = b.phase === 'warp'
        if (s.page === 'hangar' && !p.alive && !p.respawn) await button('launch').click()
        await page.waitForTimeout(90)
        continue
      }
      if (wasWarp) {
        wasWarp = false
        blockedAt = flankUntil = 0
      }
      if (!t) {
        await key('KeyH')
        await page.waitForTimeout(90)
        continue
      }
      assert.ok(b.team[1].attackers <= 2)
      if (t.blocked) {
        if (!blockedAt) blockedAt = b.time
      } else blockedAt = 0
      if (blockedAt && b.time - blockedAt > 1.9) {
        flankUntil = b.time + 1.55
        blockedAt = 0
      }
      const flank = b.time < flankUntil
      const right = t.forward < 0 && Math.abs(t.right) + Math.abs(t.up) < 0.15 ? 0.8 : t.right
      const up = flank ? 0.54 : t.up
      const dist = t.range
      const power = flank ? 1 : dist > 1130 ? 0.84 : dist > 640 ? 0.57 : dist < 305 ? 0 : 0.23
      await hold('KeyS', p.throttle > power + 0.022)
      await hold('KeyW', p.throttle < power - 0.022)
      await hold('Space', t.forward < 0.58 && !flank)
      if (s.steering === 'stick') {
        const motion = (d) =>
          clamp(Math.sign(d) * (0.052 + Math.abs(d * 4.2) ** (1 / 1.29)), 1.15) * height * 0.255
        mx = width / 2 + motion(right)
        my = height / 2 - motion(up)
      } else {
        const coarseX = Math.abs(right) > 0.27
        const coarseY = Math.abs(up) > 0.27
        await hold('ArrowLeft', coarseX && right < 0)
        await hold('ArrowRight', coarseX && right > 0)
        await hold('ArrowUp', coarseY && up > 0)
        await hold('ArrowDown', coarseY && up < 0)
        const motion = (d) => Math.round((clamp(d, 0.23) * 0.34) / 0.00389)
        mx += coarseX ? 0 : motion(right)
        my -= coarseY ? 0 : motion(up)
      }
      await page.mouse.move(mx, my)

      const firing = t.forward > 0.994 && !flank
      const ready = p.lock >= 1 && firing && dist < 1500
      if (ready) locks++
      await hold('left', firing)
      await hold('right', ready)
      if (ready && p.special <= 0 && dist < 1170) await key('KeyF')
      if (p.incoming && p.missileETA < 0.59 && p.evade <= 0) await key('KeyE')
      if (debug && (nextPrint <= b.time || status !== p.target)) {
        nextPrint = b.time + 0.56
        status = p.target
        console.log(
          b.time.toFixed(2),
          p.target,
          t.id,
          Math.round(t.range),
          'XYZ',
          ...[t.right, t.up, t.forward].map((n) => n.toFixed(3)),
          t.blocked ? 'blocked' : 'clear',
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
    const checks = await page.evaluate(() => riftwing.check())
    assert.deepEqual(checks, { contextLost: false, slotsValid: true, webglError: 0 })
    assert.deepEqual(errors, [])
    assert.ok(locks > 0 && count > 20)
    assert.deepEqual([...phases], ['combat', 'warp', 'finale', 'won'])
    assert.equal(result.page, 'outcome')
    assert.equal(result.save.unlocked, 2)
    assert.ok(result.battle.record.systems >= 2)
    console.log(
      count,
      'live input samples,',
      locks,
      'guided attack samples,',
      result.battle.record.systems,
      'systems destroyed. Level 2 unlocked.',
    )
  },
  { manual: false, width, height },
)
