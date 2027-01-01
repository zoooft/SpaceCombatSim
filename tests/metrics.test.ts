import test from 'node:test'
import assert from 'node:assert/strict'
import { FrameLog } from '../src/runtime/frames'

test('timings use the displayed interval and the deployed fleet, including rebuild gaps', () => {
  const meter = new FrameLog()
  assert.equal(meter.report().fps, 0)
  meter.append(10, 2, 0.5, 30, 20000, 40, 81)
  meter.append(15, 3, 0.75, 34, 22000, 38, 90)
  meter.append(40, 4, 1.5, 25, 11000, 34, 64)
  meter.append(60, 1, 0.25, 32, 23000, 40, 93)
  const r = meter.report()
  assert.equal(r.fps, 32)
  assert.equal(r.cpuMs.mean, 2.5)
  assert.equal(r.intervalMs.p95, 60)
  assert.equal(r.over25ms, 2)
  assert.equal(r.over50ms, 1)
  assert.deepEqual(r.load, { meanSlots: 38, meanProjectiles: 82, fullFleetFrames: 2 })
  assert.deepEqual(r.peak, { calls: 34, triangles: 23000, slots: 40, projectiles: 93 })
  meter.reset()
  assert.deepEqual(meter.report(), new FrameLog().report())
})

test('long flights retain aggregate time and peaks while percentiles use the last 7200 frames', () => {
  const meter = new FrameLog()
  for (let i = 0; i < 1200; i++) meter.append(42, 3, 0.9, 35, 30000, 40, 175)
  for (let i = 0; i < 7200; i++) meter.append(12, 2, 0.4, 20, 11500, 38, 60)
  const r = meter.report()
  assert.equal(r.frames, 8400)
  assert.equal(r.milliseconds, 136800)
  assert.equal(r.peak.projectiles, 175)
  assert.equal(r.intervalMs.max, 12)
  assert.equal(r.cpuMs.p95, 2)
  assert.equal(r.load.fullFleetFrames, 1200)
  assert.equal(r.over25ms, 1200)
})
