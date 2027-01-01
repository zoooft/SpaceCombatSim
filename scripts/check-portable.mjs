import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'

const path = 'release/Riftwing.html'
if (!existsSync(path)) throw new Error('Run npm run portable first')

// Read the artifact from disk. A browser campaign may never fetch a
// particular radio clip, fallback texture or font subset.
function verifyPayload() {
  const html = readFileSync(path, 'utf8')
  const files = new Set(
    ['audio', 'textures'].flatMap((dir) =>
      readdirSync('public/' + dir)
        .filter((file) => !file.startsWith('.'))
        .map((file) => dir + '/' + file),
    ),
  )
  const count = files.size
  const block =
    /<script type="application\/octet-stream" id="asset:([^"]+)" data-mime="[^"]+">([^<]*)<\/script>/g
  for (const [, name, encoded] of html.matchAll(block)) {
    assert.ok(files.delete(name), 'Unknown or duplicate payload ' + name)
    assert.ok(
      readFileSync('public/' + name).equals(Buffer.from(encoded, 'base64')),
      'Incorrect data for ' + name,
    )
  }
  assert.deepEqual([...files], [], 'Missing game assets')
  const fonts = [
    'barlow-condensed/files/barlow-condensed-latin-600-normal',
    'barlow-condensed/files/barlow-condensed-latin-700-normal',
    'ibm-plex-mono/files/ibm-plex-mono-latin-500-normal',
    'orbitron/files/orbitron-latin-800-normal',
  ].map((name) => '@fontsource/' + name)
  for (const subset of ['extra', 'latin-ext', 'latin', 'vietnamese'])
    fonts.push('@fontsource-variable/space-grotesk/files/space-grotesk-' + subset + '-wght-normal')
  const css = html.slice(html.indexOf('<style>'), html.indexOf('</style>'))
  for (const font of fonts) {
    const encoded = readFileSync('node_modules/' + font + '.woff2').toString('base64')
    assert.ok(css.includes('data:font/woff2;base64,' + encoded), 'Missing or stale font ' + font)
  }
  const icon = readFileSync('public/insignia.svg').toString('base64')
  assert.ok(html.includes('href="data:image/svg+xml;base64,' + icon + '"'), 'Missing flight badge')
  const notices = readFileSync('public/NOTICE.txt', 'utf8').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  assert.ok(html.includes('<pre hidden id="third-party-notices">' + notices + '</pre>'), 'Missing notices')
  console.log(count + ' game assets, ' + fonts.length + ' font subsets, badge and notices match source.')
}
verifyPayload()
if (!process.argv.includes('--assets-only')) {
  process.env.PORTABLE = '1'
  await import('./verify.mjs')
  await import('./controls.mjs')
  await import('./live.mjs')
}
