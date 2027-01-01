import assert from 'node:assert/strict'
import test from 'node:test'
import { PerspectiveCamera } from 'three'
import { Chase } from '../src/art/camera'
import { Effects } from '../src/art/effects'
import { Battle } from '../src/game/battle'
import { Rumble } from '../src/runtime/rumble'

test('damage takes priority over weapon vibration and leaving the cockpit resets both motors', () => {
  const driver = new Rumble()
  const log: string[] = []
  let heavy = 0
  const motors: Pick<GamepadHapticActuator, 'playEffect' | 'reset'> = {
    async playEffect(effect, options) {
      assert.equal(effect, 'dual-rumble')
      heavy = options?.strongMagnitude ?? 0
      log.push(effect)
      return 'complete' as const
    },
    async reset() {
      log.push('reset')
      return 'complete' as const
    },
  }
  driver.pulse('strike', motors, 0)
  const ordinary = heavy
  driver.pulse('hurt', motors, 9)
  assert.ok(ordinary < heavy)
  driver.pulse('strike', motors, 116)
  assert.equal(log.length, 2)
  driver.pulse('strike', motors, 210)
  driver.stop()
  driver.stop()
  assert.deepEqual(log, ['dual-rumble', 'dual-rumble', 'dual-rumble', 'reset'])
})
test('optional rumble handles missing, unplugged and unsupported hardware', async () => {
  const driver = new Rumble()
  driver.pulse('hurt', undefined)
  let calls = 0
  const disconnected = {
    async playEffect() {
      calls++
      throw new Error('Disconnected')
    },
    async reset() {
      throw new Error('Disconnected')
    },
  }
  driver.pulse('hurt', disconnected, 0)
  await Promise.resolve()
  driver.pulse('hurt', disconnected, 450)
  driver.stop()
  assert.equal(calls, 1)
  driver.pulse(
    'hurt',
    {
      playEffect() {
        throw Error('Unavailable')
      },
      reset: disconnected.reset,
    },
    520,
  )
  driver.stop()
})
test('reduced motion fixes chase FOV and removes secondary shake without changing roll or steering', () => {
  const b = new Battle(1)
  const effects = new Effects()
  const camera = new PerspectiveCamera(55, 16 / 9, 0.2, 10000)
  const chase = new Chase(camera, effects)
  b.settings.reducedMotion = true
  const p = b.player
  p.snapshot()
  chase.frame(b, 0.1, 0.016, 1)
  const base = camera.quaternion.clone(),
    position = camera.position.clone()
  p.boosting = true
  p.v.copy(p.dir).multiplyScalar(p.spec.boost)
  effects.shake = 1
  effects.recoil = 1
  p.bank = 0.9
  chase.frame(b, 0.3, 0.1, 1)
  assert.equal(camera.fov, 62)
  assert.ok(camera.quaternion.angleTo(base) < 0.00001)
  assert.ok(camera.position.distanceTo(position) < 0.00001)
  assert.ok(chase.ship.angleTo(base) > 0.8)
  b.settings.reducedMotion = false
  chase.frame(b, 0.4, 0.1, 1)
  assert.ok(camera.fov > 64)
  assert.ok(camera.quaternion.angleTo(base) > 0.015)
  effects.dispose()
})
