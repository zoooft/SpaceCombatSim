import assert from 'node:assert/strict'
import { run } from './harness.mjs'

await run(
  async ({ page, wait, press, frame, snap, button }) => {
    const step = () =>
      page.evaluate(() => {
        game.step()
        const b = game.battle
        return {
          ...b.inputs,
          guide: game.input.guide,
          tactical: game.input.tactical,
          rear: game.input.rear,
          order: b.ai.order,
        }
      })
    const key = (code) => page.keyboard.press(code)
    const contact = async (kind) =>
      page.evaluate((kind) => {
        const plot = game.input.plot
        const rows = plot.points.slice(0, plot.count)
        const pick = rows.find((a) =>
          kind === 'guard'
            ? a.mark === 'guard' && a.panel && a.ry > 35
            : kind === 'target'
              ? a.mark?.type === 'system' && a.panel && a.mark.system === 'shield' && a.ry < 20 && a.rx > 84
              : kind === 'alternate'
                ? a.mark?.type === 'system' && a.mark.cap.index === 2 && a.panel && a.ry > 20
                : a.mark?.type === 'craft' && a.mark.team,
        )
        if (!pick) throw new Error('Missing tactical contact ' + kind)
        return {
          x: pick.x * game.hud.scale,
          y: pick.y * game.hud.scale,
          id: pick.mark?.id ?? -1,
          currentX: plot.x * game.hud.scale,
          currentY: plot.y * game.hud.scale,
          locked: game.input.locked,
        }
      }, kind)
    // Hold an actual asynchronous dependency unfinished while choosing a ship
    // and committing launch. No weapon, actor or mission state is replaced.
    await page.evaluate(() => {
      const sky = game.gallery.sky
      const load = sky.load.bind(sky)
      const opened = new Promise((resolve) => (window.releaseSky = resolve))
      sky.load = async (level) => {
        if (level === 4) await opened
        return load(level)
      }
    })
    await key('F9')
    await press('missions')
    await press('mission', 4)
    await key('KeyI')
    assert.equal((await snap()).page, 'briefing')
    assert.equal(await page.locator('[data-id="interceptor"] .armor-stat').textContent(), '0.6%')
    await frame('briefing-flagship')
    await key('ArrowRight')
    assert.equal(await page.locator('[data-id="strike"] .armor-stat').textContent(), '79%')
    await key('Digit3')
    await key('KeyI')
    assert.equal((await snap()).page, 'hangar')
    await key('Digit3')
    await key('Enter')
    assert.equal((await snap()).page, 'loading')
    await page.evaluate(() => releaseSky())
    await wait('flight')
    assert.equal((await snap()).battle.player.kind, 'bomber')
    const triggers = async (left, right) => {
      const input = await step()
      assert.equal(input.fire, left, 'primary trigger')
      assert.equal(input.secondary, right, 'secondary trigger')
    }
    for (const a of ['left', 'right']) {
      const b = a === 'left' ? 'right' : 'left'
      await page.mouse.down({ button: a })
      await triggers(a === 'left', a === 'right')
      await page.mouse.down({ button: b })
      await triggers(true, true)
      await page.mouse.up({ button: a })
      await triggers(b === 'left', b === 'right')
      await page.mouse.up({ button: b })
      await triggers(false, false)
    }
    await page.mouse.move(720, 345)
    await page.mouse.move(782, 325, { steps: 3 })
    const steer = await step()
    assert.ok(steer.yaw > 0 && steer.pitch > 0)
    await page.keyboard.down('Tab')
    await step()
    await frame('cursor-map')
    let mx = 782,
      my = 325
    const mark = async (kind, button) => {
      const c = await contact(kind)
      mx = c.locked ? mx + c.x - c.currentX : c.x
      my = c.locked ? my + c.y - c.currentY : c.y
      await page.mouse.move(mx, my, { steps: 5 })
      await frame('cursor-' + kind)
      await page.mouse.down({ button })
      const state = await step()
      await page.mouse.up({ button })
      assert.ok(state.tactical && !state.fire && !state.secondary && !state.yaw && !state.pitch)
      if (c.id !== -1) assert.equal((await snap()).battle.player.guidance?.id, c.id)
      return state
    }
    assert.equal((await mark('target', 'right')).order, 'focus')
    assert.equal((await mark('guard', 'left')).order, 'guard')
    assert.equal((await mark('alternate', 'left')).order, 'guard')
    await frame('cursor-warden')
    await page.keyboard.up('Tab')
    const releaseMap = await step()
    assert.ok(!releaseMap.tactical && !releaseMap.fire && !releaseMap.secondary && !releaseMap.yaw)
    await key('KeyL')
    assert.equal(await page.evaluate(() => game.settings.autoLevel), false)
    await key('KeyL')
    await key('KeyP')
    await wait('pause')
    await press('leave')
    await press('home')
    await wait('home')
    console.log('Early deployment, both weapon chords and mouse steering passed.')

    // Poll the browser-facing Gamepad API using a test pad on the fourth slot.
    await page.evaluate(() => {
      window.rumbles = []
      const pad = (window.pad = {
        vibrationActuator: {
          async playEffect(effect, options) {
            window.rumbles.push([effect, options])
            return 'complete'
          },
          async reset() {
            window.rumbles.push(['reset'])
            return 'complete'
          },
        },
        axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 17 }, () => ({ pressed: false })),
      })
      Object.defineProperty(navigator, 'getGamepads', { value: () => [null, null, null, pad] })
      window.padTap = (button) => {
        pad.buttons[button].pressed = true
        game.input.poll()
        pad.buttons[button].pressed = false
        game.input.poll()
      }
    })
    const pad = (button) => page.evaluate((n) => padTap(n), button)
    await pad(13)
    await pad(13)
    await pad(0)
    await wait('missions')
    await pad(1)
    await wait('home')
    await pad(0)
    await wait('hangar')
    await pad(2)
    await wait('briefing')
    await pad(15)
    assert.equal(
      await page.locator('.intel-tabs button[aria-pressed=true]').textContent(),
      (await snap()).level === 4 ? 'Warden' : 'Sable',
    )
    await pad(1)
    await wait('hangar')
    await pad(3)
    await wait('talents')
    await pad(1)
    await wait('hangar')
    await pad(0)
    await wait('flight')
    await pad(10)
    await page.evaluate(() => {
      pad.axes = [0.78, -0.55, 0.8, -0.7]
      for (const id of [5, 6, 7, 11]) pad.buttons[id].pressed = true
    })
    const analog = await step()
    assert.equal(analog.guide, 'controller')
    assert.equal(analog.order, 'focus')
    assert.ok(analog.yaw > 0.6 && analog.pitch > 0.4 && analog.roll > 0.7 && analog.power > 0.53)
    assert.ok(analog.fire && analog.secondary && analog.boost && analog.rear)
    const pulses = await page.evaluate(() => window.rumbles)
    assert.ok(pulses.some(([type, e]) => type === 'dual-rumble' && e.strongMagnitude > 0))
    await page.evaluate(() => {
      pad.axes.fill(0)
      pad.buttons.forEach((b) => (b.pressed = false))
    })
    await step()
    await frame('input-pad')
    await page.evaluate(() => {
      pad.buttons[8].pressed = true
      game.input.poll()
    })
    assert.ok((await step()).tactical)
    await frame()
    const atlas = await contact('guard')
    await page.evaluate((a) => {
      pad.axes[0] = -1
      const n = Math.round((a.currentX - a.x) / ((1.86 * innerWidth) / 60))
      for (let j = 0; j < n; j++) game.step()
      pad.axes[0] = 0
      pad.axes[1] = -1
      const m = Math.round((a.currentY - a.y) / ((1.86 * innerWidth) / 60))
      for (let j = 0; j < m; j++) game.step()
      pad.axes[1] = 0
    }, atlas)
    await frame('pad-tactical')
    await pad(7)
    assert.equal((await step()).order, 'guard')
    await page.evaluate(() => {
      pad.buttons[8].pressed = false
      game.input.poll()
    })
    assert.equal((await step()).tactical, false)
    await pad(9)
    await wait('pause')
    assert.equal(await page.evaluate(() => window.rumbles.at(-1)[0]), 'reset')
    await pad(9)
    await wait('flight')
    await key('KeyP')
    await wait('pause')
    await press('leave')
    await press('home')
    await wait('home')
    console.log('Gamepad menu navigation, all four axes, weapons, rear view, boost, orders and pause passed.')

    await page.setViewportSize({ width: 390, height: 844 })
    const tap = (name, id) => button(name, id).tap()
    await tap('settings')
    for (const option of ['reducedMotion', 'rumble']) {
      const toggle = page.locator('[data-key="' + option + '"]')
      const current = await toggle.getAttribute('aria-checked')
      await toggle.tap()
      assert.notEqual(await toggle.getAttribute('aria-checked'), current)
      await toggle.tap()
    }
    const captions = page.locator('[data-key="captions"]')
    await captions.tap()
    assert.equal(await captions.getAttribute('aria-checked'), 'false')
    await captions.tap()
    await tap('back')
    await tap('missions')
    await tap('mission', 2)
    await wait('hangar')
    await frame('touch-deck')
    await tap('briefing')
    await wait('briefing')
    await tap('intel', 2)
    await frame('touch-briefing')
    await tap('back')
    await wait('hangar')
    await tap('launch')
    await wait('flight')
    await frame('touch-flight')
    const cdp = await page.context().newCDPSession(page)
    const touch = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
    const point = async (code, id) => {
      const box = await page.locator('[data-hold="' + code + '"]').boundingBox()
      assert.ok(box)
      return { id, x: box.x + box.width / 2, y: box.y + box.height / 2 }
    }
    await touch('touchStart', await point('KeyX', 0))
    await touch('touchEnd')
    await step()
    assert.ok((await snap()).battle.player.target)
    await touch('touchStart', await point('KeyT', 0))
    await touch('touchEnd')
    await step()
    assert.ok(['strike', 'gunship', 'interceptor', 'bomber'].includes((await snap()).battle.player.target))
    await touch('touchStart', await point('KeyF', 0))
    await touch('touchEnd')
    await step()
    await frame('touch-repair', 0.15)
    assert.match(await page.locator('[data-hold="KeyF"] span').textContent(), /^1[34]s$/)
    assert.equal(await page.locator('[data-hold="KeyE"] span').textContent(), 'Brace')
    await touch('touchStart', await point('KeyE', 0))
    await touch('touchEnd')
    await step()
    assert.ok((await snap()).battle.player.brace > 2)
    const joystick = { id: 0, x: 87, y: 464 }
    await touch('touchStart', joystick)
    const stick = { id: 0, x: 136, y: 426 }
    await touch('touchMove', stick)
    await touch('touchStart', stick, await point('KeyJ', 1))
    const sticks = await step()
    assert.equal(sticks.guide, 'touch')
    assert.ok(sticks.yaw > 0.51 && sticks.pitch > 0.36 && sticks.fire)
    await touch('touchEnd')
    const released = await step()
    assert.equal(released.fire, false)
    assert.equal(Math.abs(released.yaw) + Math.abs(released.pitch), 0)
    for (const [w, h] of [
      [390, 844],
      [844, 390],
    ]) {
      await page.setViewportSize({ width: w, height: h })
      await frame('touch-' + w)
      const station = async (code) => {
        await touch('touchStart', await point(code, 0))
        await step()
        await touch('touchEnd')
        await frame(undefined, 0.15)
        return (await snap()).battle.gunner
      }
      await station('KeyT')
      assert.equal((await snap()).battle.player.guidance.type, 'craft')
      await station('KeyY')
      const directed = (await snap()).battle
      assert.equal(directed.player.guidance.id, directed.objectiveId)
      const turret = await station('KeyZ')
      assert.ok(turret.active)
      assert.equal(
        await page
          .locator('[data-hold="KeyN"] span')
          .innerText()
          .then((x) => x.toLowerCase()),
        'approach',
      )
      assert.equal((await station('KeyN')).commands, turret.commands + 1)
      assert.notEqual((await station('KeyV')).seat, turret.seat)
      await touch('touchStart', await point('Space', 0))
      await step()
      assert.ok((await snap()).battle.gunner.zoom)
      await touch('touchEnd')
      await step()
      await frame('touch-gunner-' + w)
      assert.equal((await station('KeyZ')).seat, 'pilot')
      assert.ok(await page.locator('[data-hold="ShiftLeft"]').isVisible())
      const map = await point('Tab', 0)
      await touch('touchStart', map)
      assert.equal((await step()).tactical, true)
      await frame('touch-map-' + w)
      assert.ok(!(await page.locator('[data-hold="KeyJ"]').isVisible()))
      const row = await contact('target')
      await touch('touchStart', map, { id: 1, x: row.x, y: row.y })
      const choice = await step()
      assert.ok(choice.tactical && !choice.fire && !choice.secondary)
      assert.equal((await snap()).battle.player.guidance?.id, row.id)
      await frame('touch-target-' + w)
      await touch('touchEnd')
      await step()
      await frame()
      await touch('touchStart', await point('Tab', 0))
      await step()
      await frame()
      await touch('touchStart', map, await point('KeyC', 1))
      assert.equal((await step()).order, w === 390 ? 'focus' : 'guard')
      await touch('touchEnd')
      assert.equal((await step()).tactical, false)
      await frame()
      assert.ok(await page.locator('[data-hold="KeyJ"]').isVisible())
    }
    await page.locator('[data-hold="KeyP"]').tap()
    await wait('pause')
    await tap('resume')
    await wait('flight')
    console.log(
      'Touch settings, portrait and landscape flight, two-finger steering, firing and map orders passed.',
    )
    // The hangar keeps the battle live. Return an undamaged heavy, inspect
    // the two fleets at phone and desktop sizes and launch a one-slot ship.
    const advance = (ticks) =>
      page.evaluate((n) => {
        for (let i = 0; i < n; i++) game.step()
      }, ticks)
    await page.keyboard.down('KeyG')
    await advance(115)
    await page.keyboard.up('KeyG')
    await wait('hangar')
    const docked = (await snap()).battle
    assert.equal(docked.team[0].counts.gunship, 0)
    assert.equal(docked.team[0].gunshipWait, 0)
    assert.equal(docked.team[0].active, 19)
    await tap('briefing')
    await tap('recon')
    await wait('recon')
    await page.waitForFunction(() => game.menu.recon.model.plated)
    for (const [width, height] of [
      [1440, 900],
      [1280, 720],
      [1024, 768],
      [844, 390],
      [768, 1024],
      [390, 844],
      [320, 568],
    ]) {
      await page.setViewportSize({ width, height })
      await advance(9)
      await frame('touch-recon-' + width)
      const failures = await page.evaluate(() => {
        const problems = []
        const glass = document.querySelector('.recon .glass').getBoundingClientRect()
        for (const node of document.querySelectorAll('.recon [data-action]:not(:disabled)')) {
          const r = node.getBoundingClientRect()
          if (r.x < 0 || r.y < 0 || r.right > innerWidth + 0.1 || r.bottom > innerHeight + 0.1)
            problems.push('Off screen ' + node.dataset.action)
          if (!node.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)))
            problems.push('Covered ' + node.dataset.action)
        }
        for (const pin of game.menu.recon.model.pins)
          if (!(pin.x > 0 && pin.y > 0 && pin.x < glass.width && pin.y < glass.height))
            problems.push('Off grid ' + pin.point.name)
        return problems
      })
      assert.deepEqual(failures, [], 'Fleet recon at ' + width + ' x ' + height)
    }
    await tap('mount', 'engine')
    await tap('inspect')
    await frame('touch-recon-engine')
    assert.ok(await page.evaluate(() => game.menu.recon.model.zoom > 1))
    await tap('orient')
    await tap('reconShip', '0')
    await page.waitForFunction(() => game.menu.recon.model.plated)
    await tap('mount', 'hangar')
    await tap('inspect')
    await frame('touch-recon-bay')
    assert.match(await page.locator('.r-notes p').innerText(), /blue gate/)
    await tap('back')
    await wait('briefing')
    await tap('back')
    await wait('hangar')
    await tap('craft', 'bomber')
    await tap('launch')
    await wait('flight')
    await advance(32)
    await frame('touch-relaunch')
    const relaunched = (await snap()).battle
    assert.ok(relaunched.time > docked.time + 1)
    assert.equal(relaunched.record.deaths, 0)
    assert.equal(relaunched.player.kind, 'bomber')
    assert.equal(relaunched.team[0].active, 20)
    console.log('Live docking, seven fleet recon sizes, touch inspection and Bomber relaunch passed.')
  },
  { touch: true },
)
