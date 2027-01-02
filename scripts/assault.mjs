import assert from 'node:assert/strict'
import { run } from './harness.mjs'

// Controlled approach and sensor fixtures complement verify.mjs, whose
// four campaign sorties have no shortcuts. Reposition actors only before
// a pass. All firing, steering and station changes use browser controls.
await run(
  async ({ page, press, wait, frame, snap, quality }) => {
    const step = async (n = 1) =>
      page.evaluate((n) => {
        for (let i = 0; i < n; i++) {
          game.step()
          game.battle.roster.check()
        }
        return riftwing.snapshot().battle
      }, n)
    const key = async (k, n = 1) => {
      await page.keyboard.down(k)
      const state = await step(n)
      await page.keyboard.up(k)
      return state
    }
    const start = async (level, kind) => {
      await press('missions')
      await press('mission', level)
      await wait('hangar')
      await press('craft', kind)
      await press('launch')
      await wait('flight')
      const b = (await snap()).battle
      assert.ok(b.team.every((t) => t.active === 20 && t.slots === 20))
      return b
    }
    const leave = async () => {
      await page.keyboard.press('KeyP')
      await wait('pause')
      await press('leave')
      await press('home')
      await wait('home')
    }

    await quality(process.env.QUALITY || 'high')
    // Firefox can recenter the desktop pointer between synthetic mouse
    // steps. Use the game's absolute cursor for reproducible panel clicks
    // there. Chromium exercises the captured relative pointer by default.
    const steering = process.env.STEERING || (process.env.FIREFOX === '1' ? 'stick' : 'relative')
    assert.ok(['stick', 'relative'].includes(steering))
    if (steering === 'stick') {
      await press('settings')
      await page.locator('[data-key="controls"]').click()
      await press('back')
      await wait('home')
    }
    const save = (await snap()).save
    await page.keyboard.press('F9')
    await start(2, 'bomber')
    const actual = (await snap()).steering
    if (steering === 'stick' || process.env.STEERING) assert.equal(actual, steering)
    console.log('Assault steering', actual)
    const target = await page.evaluate(() => {
      const b = game.battle,
        c = b.caps[1],
        p = b.player,
        t = c.find('shield')
      c.toWorld(p.p.set(-515, 465, 850), p.p)
      b.flight.target(t)
      p.aimAt(t.p.x, t.p.y, t.p.z)
      p.v.copy(p.dir).multiplyScalar(84)
      p.snapshot()
      game.view.chase.reset()
      return t.id
    })
    await page.keyboard.press('KeyL')
    const rolled = await key('KeyD', 17)
    assert.equal(rolled.player.inside, null)
    assert.ok(rolled.player.lock > 0 && rolled.player.lock < 0.3)
    await frame('bomb-external')
    const closing = await step(38)
    assert.ok(closing.player.lock > 0.48 && closing.player.lock < 0.72)
    await frame('bomb-approach')
    const outside = await step(39)
    assert.equal(outside.player.lock, 1)
    assert.ok(outside.bombs.field && !outside.bombs.impact)
    await frame('bomb-field-lock')
    const ready = await step(58)
    const forecast = ready.bombs
    const cap = ready.capitals[1]
    const selected = (s) => s.capitals[1].systems.find((m) => m.id === target)
    console.log('Bomb approach', rolled.player.inside, closing.player.inside, ready.player.inside, forecast)
    assert.equal(ready.player.inside, 1)
    assert.equal(ready.player.lock, 1)
    assert.equal(forecast.locked, target)
    assert.equal(forecast.impact, target)
    assert.equal(forecast.field, false)
    const loadedStations = () =>
      page.evaluate(() => {
        const frames = game.view.squadrons
        const rack = frames.hero.material.uniforms.rack?.value
        return rack ? frames.frames.bomber.geometry.userData.rack.indexOf(rack[1]) : null
      })
    await frame('bomb-lock')
    const armed = await loadedStations()
    const detailed = ['ultra', 'high'].includes(process.env.QUALITY || 'high')
    if (detailed) assert.equal(armed, ready.player.ammo)
    const fired = await key('KeyK')
    assert.equal(fired.player.ammo, ready.player.ammo - 1)
    const launch = await page.evaluate(() => {
      const q = game.battle.ordnance.active.find((m) => m.mode === 'bomb' && m.player)
      window.lastDrop = q
      return { ballistic: q.ballistic, homing: q.guidance, accel: q.acceleration.toArray(), age: q.age }
    })
    assert.ok(launch.ballistic && !launch.homing)
    assert.ok(Math.abs(launch.accel[0]) + Math.abs(launch.accel[2]) > 4)
    await step(8)
    await frame('bomb-release')
    if (detailed) assert.equal(await loadedStations(), fired.player.ammo)
    await step(Math.max(1, Math.round(forecast.eta * 30) - 8))
    await frame('bomb-flight')
    const landed = await page.evaluate(() => {
      for (let i = 0; i < 252 && lastDrop.active; i++) game.step()
      return { age: lastDrop.age, position: lastDrop.p.toArray(), alive: lastDrop.active }
    })
    const after = (await snap()).battle
    const miss = Math.hypot(...landed.position.map((x, i) => x - forecast.end[i]))
    console.log('Bomb contact', landed, 'error', miss, 'damage', selected(ready).hp - selected(after).hp)
    assert.ok(!landed.alive && Math.abs(landed.age - forecast.eta) < 0.09)
    assert.ok(miss < 24 && selected(after).hp < selected(ready).hp - 500)
    assert.ok(after.capitals[1].shield > 0 && after.telemetry.energy[0] === 0)
    assert.ok(after.telemetry.systems[0] > 0 && after.capitals[1].hull < cap.hull)
    await step(4)
    await frame('bomb-impact')
    await leave()
    await start(2, 'gunship')
    const mark = await page.evaluate(() => {
      const b = game.battle,
        p = b.player,
        c = b.caps[1],
        m = c.find('battery')
      c.toWorld(p.p.set(-773, 513, -534), p.p)
      b.flight.target(m)
      p.aimAt(m.p.x, m.p.y, m.p.z)
      p.v.copy(p.dir).multiplyScalar(48)
      p.snapshot()
      game.view.chase.reset()
      return m.id
    })
    const station = await key('KeyZ')
    assert.equal(station.gunner.seat, 'bow')
    assert.equal(station.gunner.mark, mark)
    await frame('station-bow')
    const salvo = await key('KeyJ', 34)
    assert.ok(salvo.gunner.fired >= 2)
    assert.ok(salvo.gunner.range < station.gunner.range)
    const telescope = await key('Space', 26)
    assert.ok(telescope.gunner.zoom)
    await frame('station-zoom')
    assert.ok((await key('KeyW', 14)).gunner.orbit < station.gunner.orbit - 30)
    const aft = await key('KeyV')
    assert.equal(aft.gunner.seat, 'aft')
    assert.equal(aft.gunner.zoom, false)
    assert.equal(aft.gunner.mark, mark)
    assert.ok(aft.player.direction.reduce((s, x, i) => s + x * aft.gunner.sight[i], 0) < -0.995)
    assert.deepEqual(
      await page.evaluate(() =>
        game.hud.notices
          .filter((n) => n.life > 0 && n.msg.includes('Copilot has'))
          .map((n) => n.msg.split('  ')[0]),
      ),
      ['Aft turret'],
    )
    await frame('station-aft')
    const tracking = await key('KeyT')
    assert.notEqual(tracking.player.guidance.id, mark)
    assert.equal(tracking.gunner.mark, mark)
    const approach = await key('KeyN')
    assert.equal(approach.gunner.mark, tracking.player.guidance.id)
    assert.equal(approach.gunner.commands, 1)
    let mx = 720,
      my = 405
    await page.mouse.move(mx, my)
    await page.keyboard.down('Tab')
    await step()
    await frame('station-map')
    const pick = async (kind, button = 'left') => {
      const point = await page.evaluate((kind) => {
        const plot = game.input.plot,
          s = game.hud.scale
        let x,
          y,
          id = null
        if (kind === 'waypoint') {
          const box = plot.bounds
          x = box.left + 0.21 * (box.right - box.left)
          y = box.top + 0.47 * (box.bottom - box.top)
        } else {
          const row = plot.points
            .slice(0, plot.count)
            .find(
              (a) =>
                a.panel &&
                (kind === 'guard'
                  ? a.mark === 'guard' && a.ry > 35
                  : a.mark?.type === 'system' && a.mark.cap.index === 2 && a.ry > 20),
            )
          if (!row) throw Error('Missing map row ' + kind)
          x = row.x
          y = row.y
          id = row.mark.id ?? null
        }
        return {
          id,
          locked: game.input.locked,
          x: s * x,
          y: s * y,
          cx: s * plot.x,
          cy: s * plot.y,
          world: [(x - plot.ox) / plot.worldScale, (y - plot.oy) / plot.worldScale],
        }
      }, kind)
      mx = point.locked ? mx + point.x - point.cx : point.x
      my = point.locked ? my + point.y - point.cy : point.y
      await page.mouse.move(mx, my, { steps: 5 })
      await frame()
      const hover = await page.evaluate(() => {
        const p = game.input.plot
        return [
          p.x,
          p.y,
          p.hover()?.mark?.id ?? p.hover()?.mark ?? null,
          p.preview(game.battle)?.point.toArray() ?? null,
        ]
      })
      if (kind === 'waypoint') {
        assert.ok(hover[3])
        await frame('station-preview')
      } else assert.equal(hover[3], null)
      assert.equal(hover[2], kind === 'guard' ? 'guard' : point.id, JSON.stringify({ hover, point, mx, my }))
      await page.mouse.down({ button })
      const state = await step()
      await page.mouse.up({ button })
      assert.equal(state.gunner.fired, salvo.gunner.fired)
      assert.equal(state.gunner.mark, point.id)
      assert.equal(state.gunner.helm, kind)
      if (kind === 'waypoint') {
        const [x, , z] = state.gunner.destination
        assert.ok(Math.hypot(x - point.world[0], z - point.world[1]) < 35)
        state.gunner.destination.forEach((d, i) => assert.ok(Math.abs(d - hover[3][i]) < 0.8))
      }
      await frame('station-' + kind)
      return state
    }
    assert.equal((await pick('guard')).order, 'guard')
    const navigate = await pick('waypoint')
    assert.equal(navigate.gunner.commands, 3)
    const attack = await pick('track', 'right')
    assert.equal(attack.order, 'focus')
    assert.equal(attack.player.guidance.id, attack.gunner.mark)
    await page.keyboard.up('Tab')
    await step()
    const helm = await step(220)
    assert.ok(helm.gunner.active && helm.gunner.range < attack.gunner.range)
    assert.equal(helm.gunner.mark, attack.gunner.mark)
    assert.ok(helm.player.forwardSpeed > 0)
    assert.equal(helm.team[0].counts.gunship, 1)
    assert.equal((await key('Digit1')).gunner.seat, 'pilot')
    assert.equal((await key('Digit2')).gunner.seat, 'bow')
    assert.equal((await key('Digit3')).gunner.seat, 'aft')
    await key('KeyZ')

    // Standard browser Gamepad buttons. Hold View for several ticks both
    // before and after the chord, as a human does while opening the chart.
    await page.evaluate(() => {
      const pad = (window.pad = {
        axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 17 }, () => ({ pressed: false })),
      })
      Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] })
    })
    const chord = async (n) => {
      for (const buttons of [[8], [8, n], [8], []]) {
        await page.evaluate((a) => {
          pad.buttons.forEach((b, i) => (b.pressed = a.includes(i)))
          game.input.poll()
        }, buttons)
        await step(4)
      }
      return (await snap()).battle.gunner
    }
    const back = await chord(15)
    assert.equal(back.seat, 'aft')
    assert.equal((await chord(14)).commands, back.commands + 1)
    await frame('station-controller')
    assert.equal((await chord(15)).seat, 'pilot')
    await key('KeyT')
    assert.equal((await snap()).battle.player.guidance.type, 'craft')
    await chord(3)
    const pilot = (await snap()).battle
    assert.equal(pilot.player.guidance.id, pilot.objectiveId)
    await leave()
    console.log(
      'Two turrets, zoom, firing, separate combat and helm targets, three map orders and pad chords passed.',
    )

    // From the launch deck, witness the first charged broadside and follow
    // its shot through to a shield loss. Step the radio by simulation time
    // here because this harness does not use the wall-clock animation loop.
    await start(4, 'strike')
    const advance = async (until, limit = 1500) =>
      page.evaluate(
        ({ until, limit }) => {
          const b = game.battle
          for (let i = 0; i < limit; i++) {
            game.step()
            game.audio.tick(b, 1 / 60)
            b.roster.check()
            if (until === 'charge' && b.caps[1].points.some((p) => p.system === 'battery' && p.charge > 0.05))
              break
            if (until === 'beam' && b.fleet.lastGun?.cap === b.caps[1]) break
            if (until === 'warning' && b.fleet.warning) break
            if (until === 'elite' && b.cover.airborne) break
            if (until === 'track' && b.ai.flakOnPilot) break
            if (until === 'hit' && b.recorder.hits[2] > 0) break
          }
          return { ...riftwing.snapshot().battle, line: game.audio.caption, flakShots: b.ai.flakShots }
        },
        { until, limit },
      )
    const charge = await advance('charge')
    const battery = charge.capitals[1].systems.find((p) => p.kind === 'battery' && p.charge > 0)
    assert.ok(battery && battery.cooldown > 2.6)
    assert.equal(charge.capitals[1].battery, battery.id)
    console.log('Charging', battery.label, charge.time, charge.line)
    await frame('broadside-charge')
    const beam = await advance('beam', 240)
    assert.equal(beam.fleet.origin, battery.id)
    assert.equal(beam.fleet.victim, 0)
    assert.ok(beam.fleet.field && beam.fleet.damage > 0)
    assert.ok(Math.abs(beam.time - charge.time - battery.cooldown) < 0.02)
    assert.ok(beam.capitals[0].shield <= charge.capitals[0].shield - beam.fleet.damage)
    const receipt = beam.capitals[0].gunnery
    assert.equal(receipt.received, beam.fleet.lastBeam)
    assert.equal(receipt.from, battery.id)
    assert.equal(beam.capitals[1].gunnery.gun, battery.id)
    assert.equal(receipt.damage, beam.fleet.damage)
    assert.equal(receipt.field, true)
    assert.equal(receipt.mount, null)
    await frame('broadside-fire')
    const warn = await advance('warning', 600)
    console.log('Radio', warn.line, warn.fleet.warning, warn.time)
    assert.ok(
      warn.fleet.warning && warn.capitals[1].systems.some((s) => s.id === warn.fleet.warning && s.charge > 0),
    )
    assert.match(warn.line, /main battery/)
    await frame('broadside-radio')
    const talon = await advance('elite')
    assert.ok(talon.fleet.fired.every((n) => n >= 1))
    assert.equal(talon.cover.talon + talon.cover.queued, 3)
    const ace = await key('KeyX')
    assert.ok(ace.player.targetElite && ace.player.targetAce)
    assert.equal(ace.player.aces.filter((u) => u.elite).length, ace.cover.talon)
    await frame('ace-screen')
    const pursuer = await page.evaluate(() => {
      const b = game.battle,
        p = b.player,
        u = p.target
      u.p.copy(p.p).addScaledVector(p.dir, -395).addScaledVector(p.right, -155)
      u.aimAt(p.p.x, p.p.y, p.p.z)
      u.v.copy(u.dir).multiplyScalar(119)
      u.snapshot()
      u.target = p
      u.targetGen = p.gen
      u.decision = 0.6
      u.breakTime = 0
      b.flight.target(b.objective)
      return u.id
    })
    const spike = await step(3)
    assert.ok(spike.player.nearAttackers.includes(pursuer))
    await frame('ace-pursuit')
    const hostile = await key('KeyT')
    const first = hostile.player.guidance.id
    assert.ok(first === spike.player.missileSource || spike.player.nearAttackers.includes(first))
    let picked = first
    for (let n = 0; n < spike.player.nearAttackers.length && picked !== pursuer; n++)
      picked = (await key('KeyT')).player.guidance.id
    assert.equal(picked, pursuer)
    await frame('ace-threat')
    const mission = await key('KeyY')
    assert.equal(mission.player.guidance.id, mission.objectiveId)
    await page.evaluate(() => {
      const b = game.battle,
        c = b.caps[1],
        p = b.player,
        t = c.find('defense')
      c.toWorld(p.p.set(758, 520, -2240), p.p)
      b.flight.target(c.find('shield'))
      p.aimAt(t.p.x, t.p.y, t.p.z)
      p.v.copy(p.dir).multiplyScalar(76)
      p.snapshot()
      game.view.chase.reset()
    })
    const trackingGun = await advance('track', 216)
    const flak = trackingGun.capitals[1].systems.find((p) => p.kind === 'defense' && p.tracking)
    if (!flak)
      console.log(
        'Missing turret',
        trackingGun.player,
        trackingGun.capitals[1].systems.filter((p) => p.kind === 'defense'),
      )
    assert.ok(flak && trackingGun.player.flak <= 2)
    assert.equal(trackingGun.flakShots, 0)
    await step(18)
    await frame('flak-inbound')
    assert.equal((await key('KeyH')).player.guidance.id, flak.id)
    await frame('flak-priority')
    const hit = await advance('hit', 168)
    assert.ok(hit.flakShots > 0 && hit.telemetry.incoming[2] > 0)
    assert.ok(hit.player.shield < hit.player.maxShield)
    await frame('flak-contact')
    console.log(
      'Broadsides each side',
      hit.fleet.fired,
      'Talon',
      ace.player.aces,
      'Turret hits',
      hit.telemetry.incoming[2],
    )
    // A sealed generator calls in a specific wing. Verify that the radar,
    // forward view and tactical map retain the mark while targeting a pursuer.
    const entryNotice = () =>
      page.evaluate(() => game.hud.notices.some((n) => n.life > 0 && n.msg.includes('Direct hits')))
    assert.ok(await entryNotice())
    const track = await page.evaluate(() => {
      const b = game.battle,
        c = b.caps[1],
        p = b.player,
        t = c.find('shield')
      const wing = b.roster.teams[0][4],
        hostile = b.roster.teams[1][2]
      b.damageCapital(c, t, 1e5, p, 'bomb', t.p)
      b.flight.target(t)
      p.p.copy(t.p).addScaledVector(p.right, 915)
      p.p.y += 750
      p.aimAt(t.p.x, t.p.y, t.p.z)
      p.v.copy(p.dir).multiplyScalar(78)
      p.snapshot()
      for (const u of b.roster.teams[0]) if (u.kind === 'bomber') u.target = null
      for (const [u, x, y, z] of [
        [wing, -247, 48, 625],
        [hostile, 138, 113, 511],
      ]) {
        u.p.copy(p.p).addScaledVector(p.dir, z).addScaledVector(p.right, x).addScaledVector(p.up, y)
        const mark = u === wing ? t : wing
        u.aimAt(mark.p.x, mark.p.y, mark.p.z)
        u.v.copy(u.dir).multiplyScalar(94)
        u.target = mark
        if (mark === wing) u.targetGen = wing.gen
        u.decision = 2
        u.breakTime = 0
        u.snapshot()
      }
      game.view.chase.reset()
      return [wing.id, hostile.id]
    })
    const escorted = await step(2)
    assert.deepEqual([escorted.cover.escort, escorted.cover.pursuer], track)
    assert.equal(escorted.player.inside, null)
    assert.equal(await entryNotice(), false)
    await frame('bomber-escort')
    await page.keyboard.down('Tab')
    await step()
    await frame('escort-chart')
    await page.keyboard.up('Tab')
    let focus = escorted
    for (let n = 0; n <= escorted.cover.talon && focus.player.guidance?.id !== track[1]; n++)
      focus = await key('KeyX')
    assert.equal(focus.player.guidance.id, track[1])
    assert.equal(focus.cover.escort, track[0])
    await frame('escort-pursuer')
    await leave()

    // Position a Gunship on a braking approach to a Citadel with one
    // pylon already wrecked and its last 2 units of energy. Drop that
    // energy with real cannon fire. Let all 1,800 ticks run with both
    // wings active and check the restored field and ion wave together.
    await start(3, 'gunship')
    const total = await page.evaluate(() => {
      const b = game.battle,
        c = b.caps[1],
        p = b.player,
        s = c.find('shield')
      b.damageCapital(c, s, s.maxHp, p, 'bomb', s.p)
      b.damageShield(c, c.shield - 2, null, 'laser', s.p)
      c.toWorld(p.p.set(0, 712, -2285), p.p)
      p.aimAt(c.p.x, c.p.y + 143, c.p.z)
      p.v.copy(p.dir).multiplyScalar(32)
      p.snapshot()
      b.flight.target(null)
      game.view.chase.reset()
      return c.maxShield
    })
    await page.keyboard.down('Space')
    await key('KeyJ', 10)
    const outage = await page.evaluate(() => {
      for (let i = 0; i < 120 && game.battle.caps[1].shield > 0; i++) game.step()
      return riftwing.snapshot().battle
    })
    const ring = (state) => state.capitals[1]
    console.log('Field', ring(outage).shield, ring(outage).capacity, 'timer', ring(outage).recharge)
    assert.equal(ring(outage).generators, 3)
    assert.equal(ring(outage).shield, 0)
    assert.equal(outage.telemetry.energy[0], 2)
    assert.equal(ring(outage).capacity, total * 0.75)
    assert.equal(ring(outage).recharge, 30)
    await frame('citadel-collapse')
    await advance('coast', 28 * 60)
    const last = await advance('coast', 119)
    assert.ok(!ring(last).shield && ring(last).recharge > 0 && ring(last).recharge < 0.017)
    assert.ok(last.player.forwardSpeed > 0)
    await frame('citadel-restarting')
    const online = await advance('coast', 1)
    assert.match(last.detail, /Field down/)
    assert.doesNotMatch(online.detail, /Field down/)
    assert.equal(ring(online).recharge, 0)
    assert.equal(ring(online).shield, ring(online).capacity)
    assert.equal(ring(online).capacity, total * 0.75)
    await frame('citadel-restored')
    await advance('coast', 360)
    await frame('citadel-recharging')
    const pulse = await advance('coast', 122)
    console.log(
      'Restart at',
      online.time - outage.time,
      's, field',
      ring(pulse).shield,
      'ion wave',
      pulse.encounter.ionRadius,
    )
    assert.ok(pulse.player.alive && pulse.player.forwardSpeed > 0)
    assert.ok(pulse.encounter.ionRadius > 0 && ring(pulse).shield > 0)
    await frame('citadel-dual')
    await page.keyboard.up('Space')
    await leave()

    // Stage a weakened second battery during a charge. The pilot picks
    // the highlighted row on the map and interrupts it with actual gunfire.
    await start(4, 'strike')
    const chargingId = await page.evaluate(() => {
      const b = game.battle,
        c = b.enemy,
        p = b.player
      const gun = c.points.find((a) => a.system === 'battery' && a.number === 2)
      b.time = 12
      b.damageCapital(c, gun, gun.hp - 12, p, 'laser', gun.p)
      p.p.copy(gun.p)
      p.p.y += 491
      p.p.z += 245
      p.aimAt(gun.p.x, gun.p.y, gun.p.z)
      p.v.copy(p.dir).multiplyScalar(44)
      p.snapshot()
      gun.timer = 3.5
      game.view.chase.reset()
      return gun.id
    })
    await step(3)
    mx = 720
    my = 405
    await page.mouse.move(mx, my)
    await page.keyboard.down('Tab')
    await step()
    await frame('battery-route')
    const cursor = await page.evaluate((id) => {
      const plot = game.input.plot,
        scale = game.hud.scale
      const rows = plot.points.slice(0, plot.count).filter((a) => a.panel && a.mark?.id === id)
      if (!rows.length) return null
      const row = rows[0]
      return {
        count: rows.length,
        x: scale * (row.x - (game.input.locked ? plot.x : 0)),
        y: scale * (row.y - (game.input.locked ? plot.y : 0)),
        locked: game.input.locked,
      }
    }, chargingId)
    assert.ok(cursor && cursor.count >= 2, JSON.stringify(cursor))
    await page.mouse.move((cursor.locked ? mx : 0) + cursor.x, (cursor.locked ? my : 0) + cursor.y, {
      steps: 5,
    })
    await frame('battery-pick')
    await page.mouse.down()
    const ordered = await step()
    await page.mouse.up()
    assert.equal(ordered.player.guidance?.id, chargingId)
    await page.keyboard.up('Tab')
    const result = await key('KeyJ', 62)
    const ship = result.capitals[1]
    assert.equal(ship.gunnery.canceled, chargingId)
    assert.equal(ship.systems.find((a) => a.id === chargingId).charge, 0)
    assert.equal(result.fleet.warning, null)
    assert.equal(result.fleet.fired[1], 0)
    assert.equal(
      await page.evaluate(() => game.hud.notices.some((n) => n.life > 0 && n.msg.startsWith('Target set'))),
      false,
    )
    await frame('battery-stopped')
    await step(168)
    assert.equal((await snap()).battle.fleet.fired[1], 0)
    await leave()
    await page.keyboard.press('F9')
    assert.deepEqual((await snap()).save, save)
    console.log('Verified assault instruments, fleet state and browser controls.')
  },
  { width: 1440, height: 810 },
)
