import assert from 'node:assert/strict'
import { PNG } from 'pngjs'
import { build, createServer } from 'vite'
import { openGame } from './browser.mjs'

// Tests can run against an ephemeral local server, the production bundle or
// the portable HTML. The pilot is bundled into the test page only.
async function bundlePilot() {
  const built = await build({
    configFile: false,
    logLevel: 'silent',
    build: {
      lib: { entry: 'tests/pilot.ts', name: 'Pilots', formats: ['iife'] },
      write: false,
      minify: true,
      rolldownOptions: { external: ['three'], output: { globals: { three: 'PilotMath' } } },
    },
  })
  // Reuse the game's Three.js vector implementation. Loading a second
  // Three runtime in the test page masks import problems and emits a warning.
  const script = (Array.isArray(built) ? built[0] : built).output[0].code
  return 'var PilotMath={Vector3:game.camera.position.constructor};\n' + script
}

export async function run(
  check,
  { manual = true, width = 1280, height = 720, args = [], touch = false } = {},
) {
  let server, session
  const output = process.env.SHOTS !== '0'
  try {
    const portable = process.env.PORTABLE === '1'
    let url = portable ? 'http://127.0.0.1/Riftwing.html' : process.env.GAME_URL
    if (!url) {
      server = await createServer({
        logLevel: 'error',
        server: { port: 0, host: '127.0.0.1', hmr: false, open: false },
        optimizeDeps: { include: ['three'] },
      })
      await server.listen()
      url = server.resolvedUrls.local[0]
    }
    const location = new URL(url)
    if (manual) location.searchParams.set('test', '1')
    session = await openGame({
      url: location.href,
      width,
      height,
      args,
      touch,
      portable,
      debug: process.env.DEBUG_GAME === '1',
    })
    const { page, capture, errors } = session
    page.setDefaultTimeout(25000)
    const snap = () => page.evaluate(() => riftwing.snapshot())
    const button = (name, id = '') =>
      page
        .locator(
          '[data-action="' +
            name +
            '"]' +
            (id ? '[data-' + (name === 'mission' ? 'level' : 'id') + '="' + id + '"]' : ''),
        )
        .first()
    const wait = async (name) => {
      await page.waitForFunction(
        (name) => {
          const v = window.riftwing?.snapshot()
          return v?.ready && !v.busy && v.page === name
        },
        name,
        { polling: 32 },
      )
    }
    const press = async (name, id = '') => button(name, id).click()
    // Start each run with a fresh storage context. Change the preset through
    // the regular settings menu so comparisons use the shipped code path.
    const quality = async (preset) => {
      const clicks = ['auto', 'performance', 'high', 'ultra'].indexOf(preset)
      assert.ok(clicks >= 0, 'Unknown quality preset ' + preset)
      if (clicks > 0) {
        await press('settings')
        const selector = page.locator('[data-key=quality]')
        for (let i = 0; i < clicks; i++) await selector.click()
        await press('back')
        await wait('home')
      }
      assert.equal((await snap()).device.quality, preset)
    }
    const frame = async (name, dt = 1 / 60) => {
      if (manual) await page.evaluate((dt) => game.renderSample(dt), dt)
      if (name && output) await capture(name)
      const state = await page.evaluate(() => riftwing.check())
      assert.deepEqual(
        state,
        { contextLost: false, slotsValid: true, webglError: 0 },
        'WebGL and fleet state at ' + name,
      )
      assert.deepEqual(errors, [])
    }
    // Validate the composited output. A transparent canvas can have valid
    // backing pixels while a browser omits the layer from the screen.
    const checkCockpit = async () => {
      const image = PNG.sync.read(await page.screenshot({ clip: { x: 0, y: 0, width: 116, height: 224 } }))
      const k = Math.max(0.59, Math.min(1.95, width / 1380, height / 837))
      const x0 = Math.round((width / height < 1.09 ? 22 : width / k < 1190 || height / k < 660 ? 25 : 36) * k)
      let best = 0
      for (let x = x0 - 1; x <= x0 + Math.ceil(k * 3); x++) {
        let column = 0
        for (let y = 0; y < image.height; y++) {
          const i = (y * image.width + x) * 4,
            px = image.data
          if (px[i] > 230 && Math.abs(px[i + 1] - 117) < 18 && Math.abs(px[i + 2] - 51) < 18) column++
        }
        best = Math.max(best, column)
      }
      assert.ok(best > k * 38, 'Objective stripe missing from displayed HUD (' + best + ' pixels)')
      return best
    }
    await wait('home')
    if (manual) {
      const pilot = await bundlePilot()
      await page.addScriptTag({ content: pilot + '\nwindow.TestPilot=Pilots.Pilot' })
    }
    await check({ ...session, snap, button, wait, press, frame, checkCockpit, quality })
    assert.deepEqual(errors, [])
  } catch (error) {
    if (session) {
      const state = await session.page.evaluate(() => window.riftwing?.snapshot()).catch(() => null)
      if (state)
        console.error(
          'Failure on',
          state.page,
          'sector',
          state.level,
          'at',
          state.battle?.time,
          state.battle?.objective,
        )
      if (output) await session.capture('failure').catch(() => {})
    }
    throw error
  } finally {
    await session?.close()
    await server?.close()
  }
}
