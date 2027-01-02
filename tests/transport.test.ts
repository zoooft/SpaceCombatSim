import assert from 'node:assert/strict'
import test from 'node:test'
import { AudioTransport } from '../src/sound/transport'

function driver() {
  const requests: { kind: 'play' | 'pause'; finish: () => void; reject: (error: DOMException) => void }[] = []
  const command = (kind: 'play' | 'pause') =>
    new Promise<void>((finish, reject) => requests.push({ kind, finish, reject }))
  const context = {
    state: 'suspended' as AudioContextState,
    resume: () => command('play'),
    suspend: () => command('pause'),
  }
  const transport = new AudioTransport()
  const signal = (pause: boolean, user = false) => transport.sync(context, pause, user)
  return { context, requests, signal }
}

test('a disconnected audio device keeps one wake request and allows a trusted gesture to unlock it', async () => {
  const { signal, requests } = driver()
  for (let i = 0; i < 600; i++) signal(false)
  assert.equal(requests.length, 1)
  for (let i = 0; i < 600; i++) signal(false, true)
  assert.equal(requests.length, 2)
  requests[0].finish()
  await Promise.resolve()
  signal(false, true)
  assert.equal(requests.length, 2)
  requests[1].reject(new DOMException('Navigated away from page', 'InvalidStateError'))
  await Promise.resolve()
  signal(false, true)
  assert.equal(requests.length, 3)
  requests[2].finish()
})

test('a fast pause and resume keeps the last intent through async audio transitions', async () => {
  const { context, requests, signal } = driver()
  context.state = 'running'
  signal(false, true)
  signal(true)
  signal(true)
  signal(false)
  assert.deepEqual(
    requests.map((x) => x.kind),
    ['pause', 'play'],
  )
  requests[0].reject(new DOMException('Superseded', 'AbortError'))
  requests[1].finish()
  await Promise.resolve()
  signal(false, true)
  context.state = 'closed'
  signal(true)
  signal(false, true)
  assert.equal(requests.length, 2)
})

test('a denied sound start can retry on the next user gesture', async () => {
  const { requests, signal } = driver()
  signal(false, true)
  requests[0].reject(new DOMException('No user activation', 'NotAllowedError'))
  await Promise.resolve()
  signal(false, true)
  assert.equal(requests.length, 2)
  requests[1].finish()
})
