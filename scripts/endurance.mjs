import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { run } from './harness.mjs'

// Repeat identical launch, combat and unload paths in one browser page.
// Persistent caches are allowed to fill. The third pass must reuse them.
const craft = ['', 'strike', 'gunship', 'bomber', 'interceptor']
const passes = Number(process.env.PASSES || 3)
assert.ok(Number.isSafeInteger(passes) && passes >= 3)
const usage = ({ device }) => ({
  textures: device.textures,
  geometries: device.geometries,
  programs: device.programs,
})
await run(
  async ({ page, press, snap, wait, frame, errors, warnings }) => {
    const report = []
    const original = (await snap()).save
    await press('dev')
    for (let cycle = 1; cycle <= passes; cycle++) {
      for (const level of [1, 2, 3, 4]) {
        await press('missions')
        await press('mission', level)
        await wait('hangar')
        await press('craft', craft[level])
        await press('launch')
        await wait('flight')
        await page.evaluate((kind) => {
          const pilot = new TestPilot(kind, true)
          const b = game.battle
          for (let j = 0; j < 300; j++) {
            pilot.fly(b)
            game.step(false)
            if (j % 74 === 0) game.renderSample(0.04)
          }
        }, craft[level])
        await frame('')
        const battle = await snap()
        assert.equal(battle.page, 'flight')
        assert.equal(battle.battle.team[0].slots, 20)
        assert.equal(battle.battle.team[1].slots, 20)
        assert.ok(battle.battle.projectiles > 0)
        await page.keyboard.press('p')
        await wait('pause')
        await press('leave')
        await press('home')
        await wait('home')
        await frame('')
        const home = await snap()
        assert.equal(home.battle, null)
        assert.ok(home.dev)
        const row = { cycle, level, battle: usage(battle), lobby: usage(home) }
        report.push(row)
        console.log('Pass', cycle, 'sector', level, 'after return', row.lobby)
        if (cycle > 2) {
          const warmed = report[4 + level - 1]
          for (const scene of ['battle', 'lobby'])
            for (const key of ['textures', 'geometries', 'programs']) {
              assert.ok(
                row[scene][key] <= warmed[scene][key],
                key + ' count grew in ' + scene + ' after cache warmup',
              )
            }
        }
      }
    }
    await press('dev')
    assert.deepEqual((await snap()).save, original)
    assert.deepEqual(errors, [])
    writeFileSync(
      'artifacts/endurance.json',
      JSON.stringify({ passes, report, errors, warnings }, null, 2) + '\n',
    )
    console.log(passes * 4, 'flights completed. Resource counts stable.')
  },
  { width: 960, height: 540 },
)
