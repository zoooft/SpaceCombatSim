import { existsSync } from 'node:fs'
if (!existsSync('release/Riftwing.html')) throw new Error('Run npm run portable first')
process.env.PORTABLE = '1'
await import('./verify.mjs')
await import('./controls.mjs')
await import('./live.mjs')
