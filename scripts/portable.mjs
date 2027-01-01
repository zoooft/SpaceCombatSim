import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { extname } from 'node:path'
import { build } from 'vite'

const text = (file) => readFileSync(file, 'utf8')
const encode = (file) => readFileSync(file).toString('base64')
const types = {
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.uv': 'application/octet-stream',
}

// Library mode inlines imported font assets. Public resources are binary
// payloads in inert script nodes, outside the JavaScript parser's workload.
const built = await build({
  configFile: false,
  publicDir: false,
  logLevel: 'warn',
  base: './',
  build: {
    lib: { entry: 'src/main.ts', name: 'Riftwing', formats: ['iife'] },
    target: 'es2022',
    write: false,
    cssCodeSplit: false,
    minify: true,
  },
})
const files = (Array.isArray(built) ? built[0] : built).output
const scripts = files.filter((f) => f.type === 'chunk')
const styles = files.filter((f) => f.type === 'asset' && f.fileName.endsWith('.css'))
assert.equal(scripts.length, 1, 'A portable release must have only one script')
assert.equal(styles.length, 1, 'A portable release must have only one stylesheet')
const js = scripts[0].code.replace(/<\/script/gi, '<\\/script')
const css = styles[0].source
assert.ok(!/url\s*\(\s*["']?(?!data:)[^"'\s)]/i.test(css), 'A font or background URL still needs a server')

const assets = []
for (const dir of ['textures', 'audio']) {
  for (const file of readdirSync('public/' + dir).sort()) {
    if (file.startsWith('.')) continue
    const name = dir + '/' + file
    assert.match(name, /^[a-zA-Z0-9./_-]+$/)
    const mime = types[extname(name)]
    assert.ok(mime, 'Unknown asset ' + name)
    const bin = encode('public/' + name)
    assets.push(
      '<script type="application/octet-stream" id="asset:' +
        name +
        '" data-mime="' +
        mime +
        '">' +
        bin +
        '</script>',
    )
  }
}

const icon = 'data:image/svg+xml;base64,' + encode('public/insignia.svg')
const notices = text('public/NOTICE.txt').replace(/&/g, '&amp;').replace(/</g, '&lt;')
const template = text('index.html')
const release = template
  .replace('./insignia.svg', icon)
  .replace(/<link\s+rel="preload"[^>]*>/g, '')
  .replace('</head>', () => '<style>' + css + '</style>\n</head>')
  .replace(
    /<script\s+type="module"\s+src="\/src\/main\.ts"\s*><\/script>/,
    () =>
      '<pre hidden id="third-party-notices">' +
      notices +
      '</pre>\n' +
      assets.join('\n') +
      '\n<script>' +
      js +
      '</script>',
  )
assert.ok(
  release.includes('id="third-party-notices"') && !release.includes('src="/src/main.ts"'),
  'HTML template did not match',
)
const path = 'release/Riftwing.html'
mkdirSync('release', { recursive: true })
writeFileSync(path, release)
console.log(
  path +
    '   ' +
    (Buffer.byteLength(release) / 1048576).toFixed(2) +
    ' MiB   ' +
    assets.length +
    ' game assets and local fonts',
)
