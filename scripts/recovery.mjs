import assert from 'node:assert/strict'
import { run } from './harness.mjs'

// Trigger actual context destruction. The normal campaign checks never
// request this extension or skip a WebGL error to pass.
await run(async ({ page, frame, press, snap, wait, checkCockpit, errors, warnings }) => {
  const lose = async () => {
    const supported = await page.evaluate(() => {
      window.dropContext = game.device.renderer.getContext().getExtension('WEBGL_lose_context')
      window.dropContext?.loseContext()
      return !!window.dropContext
    })
    assert.ok(supported, 'Recovery test requires WEBGL_lose_context')
    await page.locator('#signal-lost').waitFor()
    assert.equal(await page.locator('#deck').evaluate((e) => e.inert), true)
    await page.keyboard.press('Enter')
    await page.keyboard.press('Escape')
    assert.equal(await page.evaluate(() => game.device.renderer.getContext().isContextLost()), true)
  }
  const restore = async () => {
    await page.evaluate(() => window.dropContext.restoreContext())
    await page.locator('#signal-lost').waitFor({ state: 'detached' })
    assert.equal(await page.locator('#deck').evaluate((e) => e.inert), false)
    await frame()
  }
  const sample = () =>
    page.evaluate(() => {
      game.view.chase.reset()
      game.renderSample(0)
      const gl = game.device.renderer.getContext()
      const w = gl.drawingBufferWidth,
        h = gl.drawingBufferHeight
      const buf = new Uint8Array(w * h * 4)
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf)
      let lit = 0,
        sum = 0
      for (let i = 0; i < buf.length; i += 4) {
        const brightness = buf[i] + buf[i + 1] + buf[i + 2]
        if (brightness > 108) lit++
        sum += brightness
      }
      return { fraction: lit / (w * h), mean: sum / (w * h) }
    })
  await press('dev')
  await press('missions')
  await press('mission', 2)
  await wait('hangar')
  await press('craft', 'gunship')
  // Hold either shader compilation path at a controlled boundary. The outage
  // overlaps an outstanding launch and must never spend a combat tick.
  await page.evaluate(() => {
    const renderer = game.device.renderer
    const method = renderer.extensions.has('KHR_parallel_shader_compile') ? 'compileAsync' : 'compile'
    const original = renderer[method]
    const pending = new Promise((resolve) => {
      window.releaseCompile = resolve
    })
    renderer[method] = async (...args) => {
      renderer[method] = original
      await original.apply(renderer, args)
      window.compiled = true
      await pending
    }
  })
  await press('launch')
  await page.waitForFunction(() => window.compiled)
  await lose()
  await page.evaluate(() => window.releaseCompile())
  assert.equal((await snap()).page, 'loading')
  await restore()
  await wait('pause')
  assert.equal((await snap()).battle.tick, 0)
  await press('resume')
  await wait('flight')
  await page.keyboard.down('KeyJ')
  await page.evaluate(() => {
    for (let i = 0; i < 97; i++) game.step()
  })
  await page.keyboard.up('KeyJ')
  await frame('before-restore')
  const before = await snap(),
    pixels = await sample()
  assert.ok(before.battle.projectiles > 0)
  assert.ok(pixels.fraction > 0.08)
  await lose()
  await wait('pause')
  await page.evaluate(() => {
    for (let i = 0; i < 61; i++) game.step()
  })
  assert.deepEqual((await snap()).battle, before.battle)
  await restore()
  await wait('pause')
  const still = await snap()
  assert.deepEqual(still.save, before.save)
  assert.equal(still.battle.tick, before.battle.tick)
  await press('resume')
  await wait('flight')
  const after = await sample()
  assert.ok(
    Math.abs(after.mean - pixels.mean) < pixels.mean * 0.06,
    'Restored frame lost lighting or textures',
  )
  assert.ok(Math.abs(after.fraction - pixels.fraction) < 0.04, 'Restored frame lost geometry')
  await page.evaluate(() => {
    for (let i = 0; i < 28; i++) game.step()
  })
  await frame('after-restore')
  await checkCockpit()
  assert.equal((await snap()).battle.tick, before.battle.tick + 28)
  assert.deepEqual(errors, [])
  console.log(
    'Recovered launch and combat with the original slot allocation, cooldowns, projectiles and save.',
  )
  console.log('WebGL image before and after', pixels, after, 'warnings', warnings)

  // A misconfigured static server can return its HTML route for a missing
  // texture. Force three such responses on the next sector. The single-file
  // edition already has its graphics and deliberately makes no requests.
  if (process.env.PORTABLE === '1') return
  const faults = ['orbit-3.jpg', 'bomber.uv', 'citadel-ao.webp']
  for (const asset of faults) {
    await page.route('**/textures/' + asset, (route) =>
      route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: '<!doctype html><title>Missing map</title>',
      }),
    )
  }
  const first = warnings.length
  await page.keyboard.press('KeyP')
  await wait('pause')
  await press('leave')
  await press('home')
  await wait('home')
  await press('settings')
  const quality = page.locator('[data-key=quality]')
  await quality.click()
  await quality.click()
  await press('back')
  await press('missions')
  await press('mission', 3)
  await wait('hangar')
  await press('craft', 'bomber')
  await press('launch')
  await wait('flight')
  await page.evaluate(() => {
    for (let i = 0; i < 60; i++) game.step()
  })
  await frame('flight-fallback')
  await checkCockpit()
  const fallback = await snap()
  assert.equal(fallback.device.quality, 'high')
  assert.equal(fallback.battle.player.kind, 'bomber')
  assert.equal(fallback.battle.tick, 60)
  assert.ok((await sample()).fraction > 0.08)
  assert.deepEqual(
    warnings.slice(first).sort(),
    [
      'Using low-resolution sky in sector 3',
      'Using dynamic hull lighting without baked occlusion for bomber',
      'Using dynamic hull lighting without baked occlusion for citadel',
    ].sort(),
  )
  assert.deepEqual(errors, [])
  console.log('Launched with missing sky, fighter UV data and station shadows. All three fallbacks reported.')
})
