import assert from 'node:assert/strict'
import type { Battle } from '../src/game/battle'
import type { Hardpoint } from '../src/game/capital'

/** Damage fixture for isolated subsystem and transition tests. Use one
 * actual support hit per armor seal before the pilot lands the last shot.
 * End-to-end sorties use only Pilot and never call this helper. */
export function breakMount(b: Battle, point: Hardpoint) {
  const gun = b.atlas.find('battery')
  assert.ok(point.vulnerable)
  for (let i = point.seals; i > 0; i--) {
    assert.ok(gun)
    b.damageCapital(point.cap, point, 1, gun, 'turret', point.p)
    assert.equal(point.seals, i - 1)
  }
  b.damageCapital(point.cap, point, point.hp, b.player, 'laser', point.p)
  assert.equal(point.hp, 0)
}
