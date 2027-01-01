import assert from 'node:assert/strict'

// Exercise the real menu between craft selection and launch. The survey
// borrows the live renderer and must return its complete viewport.
export async function inspectFleet({ page, frame, wait, press, snap }, level) {
  const initial = await snap()
  const key = (code) => page.keyboard.press(code)
  const read = () =>
    page.evaluate(() => {
      const m = game.menu.recon.model
      const pin = m.pins.find((p) => p.point === m.point)
      const bounds = document.querySelector('.glass').getBoundingClientRect()
      return {
        count: m.pins.length,
        inBounds: m.pins.every((p) => p.x > 0 && p.x < bounds.width && p.y > 0 && p.y < bounds.height),
        x: pin.x,
        y: pin.y,
        id: m.point.id,
        zoom: m.zoom,
        ship: m.ship.kind,
        system: m.point.system,
        offset: Math.hypot(pin.x - bounds.width / 2, pin.y - bounds.height / 2),
      }
    })
  const painted = () => page.waitForFunction(() => game.menu.recon?.model.plated)
  await key('KeyI')
  await wait('briefing')
  await frame('brief-' + level)
  if (level === 1) await key('KeyV')
  else await press('recon')
  await wait('recon')
  await painted()
  await frame('scan-' + level)
  const full = await read()
  assert.ok(full.inBounds && full.count >= 7)
  assert.equal(full.ship, ['', 'dreadnought', 'carrier', 'citadel', 'dreadnought'][level])
  assert.equal(full.system, 'shield')
  await key('KeyE')
  assert.notEqual((await read()).id, full.id)
  const box = await page.locator('.glass').boundingBox()
  const x = box.x + box.width * 0.56,
    y = box.y + box.height * 0.39
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 120, y - 32, { steps: 5 })
  await page.mouse.up()
  await frame('')
  const rotated = await read()
  assert.ok(rotated.inBounds)
  await press('orient')
  await frame('')
  const reset = await read()
  assert.ok(Math.hypot(rotated.x - reset.x, rotated.y - reset.y) > 3)
  const focus = ['', 'engine', 'hangar', 'core', 'bridge'][level]
  await press('mount', focus)
  await key('Enter')
  await frame('scan-close-' + level)
  const close = await read()
  assert.equal(close.system, focus)
  assert.ok(close.zoom > 1 && close.offset < 1)
  await key('Enter')
  await frame('')
  assert.equal((await read()).zoom, 1)
  if (level !== 3) {
    await key('ArrowRight')
    await painted()
    await frame('scan-secondary-' + level)
    assert.equal((await read()).ship, level === 2 ? 'carrier' : 'corvette')
  }
  await press('reconShip', '0')
  await painted()
  await frame(level === 1 ? 'scan-atlas' : '')
  assert.equal((await read()).ship, 'atlas')
  await key('Escape')
  await wait('briefing')
  await key('Escape')
  await wait('hangar')
  await frame('')
  assert.equal(
    await page.evaluate(() => {
      const r = game.device.renderer
      const result = {
        copy(v) {
          return v
        },
      }
      const rect = r.getViewport(result),
        dim = r.getSize({
          set(x, y) {
            return { x, y }
          },
        })
      return rect.x === 0 && rect.y === 0 && rect.z === dim.x && rect.w === dim.y
    }),
    true,
  )
  assert.deepEqual((await snap()).save, initial.save)
  assert.equal((await snap()).ship, initial.ship)
}
