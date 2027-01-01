import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { run } from './harness.mjs'

// The proof in geometry.test.ts operates on triangle winding. This independent
// check compares composited WebGL pixels with every triangle enabled. Reading
// the framebuffer deliberately synchronizes the GPU, so timing tests run apart.
await run(
  async ({ page, press, wait, frame, errors, warnings, quality }) => {
    await quality(process.env.QUALITY || 'high')
    const records = []
    await press('dev')
    for (const [level, kind] of [
      [1, 'strike'],
      [2, 'gunship'],
      [3, 'bomber'],
      [4, 'interceptor'],
    ]) {
      await press('missions')
      await press('mission', level)
      await wait('hangar')
      await press('craft', kind)
      await press('launch')
      await wait('flight')
      const samples = await page.evaluate(
        ({ kind }) => {
          const b = game.battle,
            v = game.view,
            d = game.device,
            r = d.renderer
          const gl = r.getContext()
          const pixels = () => {
            const w = gl.drawingBufferWidth,
              h = gl.drawingBufferHeight
            const data = new Uint8Array(w * h * 4)
            gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data)
            return new Uint32Array(data.buffer)
          }
          const hero = v.squadrons.hero
          const results = []
          b.inputs.fire = true
          b.inputs.secondary = true
          for (const advance of [0, 158, 213]) {
            for (let i = 0; i < advance; i++) game.step(false)
            if (!b.controlsEnabled) throw Error('Lost control before sample')
            for (const detail of [1, 2]) {
              d.lite = detail === 1
              v.chase.reset()
              game.renderSample(1 / 60)
              const cut = hero.geometry,
                complete = game.frames.get(kind, 0, detail).mesh
              if (!hero.visible) throw Error('Missing pilot mesh')
              const region =
                cut === complete ? 'full' : cut === game.frames.tail(complete, kind, true) ? 'center' : 'wide'
              const compare = pixels()
              hero.geometry = complete
              r.render(v.scene, v.camera)
              const reference = pixels()
              hero.geometry = cut
              let changed = 0
              for (let k = 0; k < compare.length; k++) if (compare[k] !== reference[k]) changed++
              results.push({
                kind,
                tick: b.tickCount,
                detail,
                region,
                changed,
                pixels: reference.length,
                triangles: cut.index.count / 3,
                complete: complete.index.count / 3,
              })
            }
          }
          return results
        },
        { kind },
      )
      await frame('')
      assert.ok(
        samples.every((s) => s.changed === 0),
        'Geometry changed visible pixels ' + JSON.stringify(samples),
      )
      assert.ok(samples.some((s) => s.region === 'center' && s.triangles < s.complete * 0.62))
      records.push(...samples)
      await page.keyboard.press('KeyP')
      await wait('pause')
      await press('leave')
      await press('home')
      await wait('home')
    }
    assert.deepEqual(errors, [])
    const pixels = records.reduce((sum, data) => sum + data.pixels, 0)
    console.table(records)
    console.log('Compared', pixels, 'pixels in', records.length, 'flight frames. All match.')
    writeFileSync(
      'artifacts/visibility.json',
      JSON.stringify({ records, pixels, errors, warnings }, null, 2) + '\n',
    )
  },
  { width: 960, height: 540 },
)
