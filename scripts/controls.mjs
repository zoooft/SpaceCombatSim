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
      const map = await point('Tab', 0)
      await touch('touchStart', map)
      assert.equal((await step()).tactical, true)
      await frame('touch-map-' + w)
      assert.ok(!(await page.locator('[data-hold="KeyJ"]').isVisible()))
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
  },
  { touch: true },
)
