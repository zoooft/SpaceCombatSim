import { clamp, levels, classes } from './data'
import type { Level, ShipClass } from './data'

export const tree = [
  {
    title: 'Siege',
    theme: '#ff9149',
    path: [
      {
        id: 'cascade',
        name: 'Arc cascade',
        cost: 1,
        description:
          'Destroy a subsystem to arc 330 damage into two nearby systems. Arc kills chain once at half power.',
      },
      {
        id: 'swarm',
        name: 'Split payload',
        cost: 3,
        description: 'Fire two extra homing warheads with every guided shot, including torpedoes.',
      },
      {
        id: 'breach',
        name: 'Hull breach',
        cost: 6,
        description: 'Overkill damage tears through armor. Destroying a module also removes 8% of the hull.',
      },
      {
        id: 'rail',
        name: 'Siege lance',
        cost: 9,
        description:
          'Fire a shield-piercing lance on every eighth volley while charged. Recharges in 3.6 seconds. Heavy mounts hit hardest.',
      },
    ],
  },
  {
    title: 'Ace pilot',
    theme: '#61e2ff',
    path: [
      {
        id: 'skim',
        name: 'Hull skimmer',
        cost: 1,
        description: 'Fly within 100 m of an enemy hull to double your fire rate and rapidly refill boost.',
      },
      {
        id: 'drift',
        name: 'Slipstream',
        cost: 3,
        description:
          'Enter a brake drift to reload two rounds and fire 70% faster for 3 seconds. Recharges in 9 seconds.',
      },
      {
        id: 'reflect',
        name: 'Return to sender',
        cost: 6,
        description:
          'Evade or brace within 240 m of a missile to seize it and strike its launcher for triple damage.',
      },
      {
        id: 'revive',
        name: 'Second sun',
        cost: 9,
        description:
          'Once per deployment, fatal damage restores your shields and half your hull, with 5 seconds of immunity.',
      },
    ],
  },
  {
    title: 'Fleet command',
    theme: '#6cf2be',
    path: [
      {
        id: 'link',
        name: 'Relay grid',
        cost: 1,
        description: 'Kills repair nearby allies. Gunship pulses reach 850 m and repair twice as much hull.',
      },
      {
        id: 'escort',
        name: 'Linked wing',
        cost: 3,
        description:
          'Two allied fighters form up on you and fire synchronized shots whenever you pull the trigger.',
      },
      {
        id: 'hack',
        name: 'False orders',
        cost: 6,
        description:
          'Hit a battery or flak gun below 75% with a secondary to turn it against its own ship for 12 seconds.',
      },
      {
        id: 'drones',
        name: 'Drone screen',
        cost: 9,
        description:
          'Two drones orbit your ship, heal nearby allies and shoot down missiles. They add their own covering fire.',
      },
    ],
  },
] as const
export type Talent = (typeof tree)[number]['path'][number]['id']
export type Quality = 'auto' | 'performance' | 'high' | 'ultra'
export type Controls = 'relative' | 'stick'
export interface Settings {
  muted: boolean
  music: number
  volume: number
  radio: number
  shake: number
  reducedMotion: boolean
  rumble: boolean
  sensitivity: number
  autoLevel: boolean
  invert: boolean
  quality: Quality
  controls: Controls
  hints: boolean
  aimAssist: boolean
  stats: boolean
  captions: boolean
}
export interface RecordCard {
  seconds: number
  kills: number
  aces: number
  gunships: number
  systems: number
  saves: number
  deaths: number
  carrier: number
  points: number
}
export interface Progress {
  unlocked: Level
  selected: Level
  earned: number
  cleared: boolean
  talents: Talent[]
  equipped?: Talent[]
  ribbons: Level[]
  results: Partial<Record<Level, RecordCard>>
  ship: ShipClass
}
export const defaults: Settings = {
  muted: false,
  volume: 0.72,
  music: 0.48,
  radio: 0.84,
  shake: 0.65,
  reducedMotion: globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
  rumble: true,
  sensitivity: 1,
  autoLevel: true,
  invert: false,
  quality: 'auto',
  controls: 'relative',
  hints: true,
  aimAssist: true,
  stats: false,
  captions: true,
}
export function newCampaign(): Progress {
  return {
    unlocked: 1,
    selected: 1,
    earned: 1,
    cleared: false,
    talents: [],
    ribbons: [],
    results: {},
    ship: 'strike',
  }
}

export function available(save: Progress) {
  let remaining = save.earned
  for (const branch of tree)
    for (const perk of branch.path) if (save.talents.includes(perk.id)) remaining -= perk.cost
  return remaining
}
export function canBuy(save: Progress, id: Talent) {
  if (save.talents.includes(id)) return false
  for (const branch of tree) {
    const i = branch.path.findIndex((p) => p.id === id)
    if (i >= 0)
      return (!i || save.talents.includes(branch.path[i - 1].id)) && available(save) >= branch.path[i].cost
  }
  return false
}
// Each horizontal row supplies one active ability. Keep every unlocked
// node, including those in saves made before individual rows were selectable.
const tiers = new Map<Talent, number>()
for (const branch of tree) branch.path.forEach((perk, i) => tiers.set(perk.id, i))
export function loadout(save: Progress) {
  const slots: Talent[] = []
  for (const id of save.talents) {
    const rank = tiers.get(id)
    if (rank !== undefined) slots[rank] = id
  }
  if (save.equipped)
    for (const id of save.equipped) {
      const rank = tiers.get(id)
      if (rank !== undefined && save.talents.includes(id)) slots[rank] = id
    }
  return slots
}
export function equip(save: Progress, id: Talent) {
  if (!save.talents.includes(id)) return invest(save, id)
  const slots = loadout(save),
    rank = tiers.get(id)
  if (rank === undefined || slots[rank] === id) return false
  slots[rank] = id
  save.equipped = slots
  return true
}
export function invest(save: Progress, id: Talent) {
  if (!canBuy(save, id)) return false
  save.talents.push(id)
  if (save.equipped) {
    const slots = loadout(save)
    slots[tiers.get(id)!] = id
    save.equipped = slots
  }
  return true
}
export function complete(progress: Progress, level: Level, card: RecordCard) {
  progress.results[level] = { ...card }
  const next = Math.min(4, level + 1) as Level
  if (progress.unlocked < next) progress.unlocked = next
  progress.selected = next
  if (level === 4) progress.cleared = true
}

const key = 'riftwing:campaign:v1'
const configKey = 'riftwing:settings:v1'

function readCampaign(raw: string | null): Progress {
  const p = newCampaign()
  if (!raw) return p
  const obj = JSON.parse(raw)
  if (!obj || !levels.includes(obj.unlocked)) return p
  p.unlocked = obj.unlocked
  if (levels.includes(obj.selected) && obj.selected <= p.unlocked) p.selected = obj.selected
  if (classes.includes(obj.ship)) p.ship = obj.ship
  if (obj.cleared === true && p.unlocked === 4) p.cleared = true
  if (Number.isSafeInteger(obj.earned)) p.earned = clamp(obj.earned, 1, 1e6)
  if (Array.isArray(obj.talents)) for (const entry of obj.talents) invest(p, entry)
  if (Array.isArray(obj.equipped)) {
    const active = loadout(p)
    if (
      obj.equipped.length === active.length &&
      obj.equipped.every((entry: Talent, i: number) => p.talents.includes(entry) && tiers.get(entry) === i)
    )
      p.equipped = obj.equipped.slice()
  }
  // Old saves have no ribbons. Keep only validated, cleared records so
  // badges and the mission picker cannot inherit malformed storage values.
  const fields: (keyof RecordCard)[] = [
    'seconds',
    'kills',
    'aces',
    'gunships',
    'systems',
    'saves',
    'deaths',
    'carrier',
    'points',
  ]
  for (const id of levels) {
    if (id > p.unlocked) continue
    const card = obj.results?.[id]
    if (card && typeof card === 'object' && fields.every((k) => Number.isFinite(card[k]) && card[k] >= 0)) {
      const row = {} as RecordCard
      for (const k of fields) row[k] = clamp(card[k], 0, k === 'carrier' ? 100 : 1e7)
      p.results[id] = row
      if (Array.isArray(obj.ribbons) && obj.ribbons.includes(id)) p.ribbons.push(id)
    }
  }
  return p
}
function readSettings(raw: string | null): Settings {
  const result = { ...defaults }
  if (!raw) return result
  const settings = JSON.parse(raw)
  for (const k of Object.keys(defaults) as (keyof Settings)[]) {
    const value = settings?.[k]
    if (typeof value !== typeof defaults[k]) continue
    if (k === 'quality' && !['auto', 'high', 'performance', 'ultra'].includes(value)) continue
    if (k === 'controls' && !['relative', 'stick'].includes(value)) continue
    Object.assign(result, {
      [k]:
        typeof value === 'number'
          ? clamp(value, k === 'sensitivity' ? 0.2 : 0, k === 'sensitivity' ? 2.5 : 1)
          : value,
    })
  }
  return result
}

/** A developer sortie uses an isolated copy so free select never skips campaign saves. */
export class Profile {
  private normal: Progress = newCampaign()
  private sandbox?: Progress
  settings = { ...defaults }
  persistent = true
  constructor(private storage?: Pick<Storage, 'getItem' | 'setItem'>) {
    try {
      if (!storage && typeof window !== 'undefined') this.storage = window.localStorage
      this.normal = readCampaign(this.storage?.getItem(key) ?? null)
    } catch {
      this.persistent = false
    }
    try {
      this.settings = readSettings(this.storage?.getItem(configKey) ?? null)
    } catch {
      this.persistent = false
    }
  }
  /** A transfer file includes campaign data only. Controller, audio and
   * display preferences stay on the device where they were configured. */
  exportCampaign() {
    if (this.sandbox) return null
    return JSON.stringify({ format: 'riftwing-campaign', version: 1, progress: this.normal }, null, 2)
  }
  restoreCampaign(data: string) {
    if (this.sandbox) return false
    const loaded = previewCampaign(data)
    if (!loaded) return false
    this.normal = loaded
    this.save()
    return true
  }
  get progress() {
    return this.sandbox ?? this.normal
  }
  get dev() {
    return !!this.sandbox
  }
  commissionsGunship(level: Level) {
    return level === 2 && !this.progress.results[2]
  }
  toggleDev() {
    if (this.sandbox) {
      this.sandbox = undefined
      return
    }
    this.sandbox = { ...structuredClone(this.normal), unlocked: 4 }
  }
  save() {
    if (!this.storage) return
    try {
      if (!this.sandbox) this.storage.setItem(key, JSON.stringify(this.normal))
      this.storage.setItem(configKey, JSON.stringify(this.settings))
      this.persistent = true
    } catch {
      this.persistent = false
    }
  }
}

export const maxSaveSize = 64 * 1024
/** Parse into a new validated profile before touching the player's run.
 * Treat a damaged file as a failed import, never as a request to reset. */
export function previewCampaign(data: string): Progress | null {
  if (!data || data.length > maxSaveSize) return null
  try {
    const envelope = JSON.parse(data)
    if (envelope?.version !== 1 || envelope.format !== 'riftwing-campaign') return null
    const c = envelope.progress
    if (!c || !levels.includes(c.unlocked) || !classes.includes(c.ship)) return null
    if (!Array.isArray(c.talents) || !Array.isArray(c.ribbons)) return null
    if (!c.results || typeof c.results !== 'object' || Array.isArray(c.results)) return null
    const loaded = readCampaign(JSON.stringify(c))
    if (
      ['unlocked', 'earned', 'selected', 'cleared', 'ship'].some((k) => c[k] !== loaded[k as keyof Progress])
    )
      return null
    if (c.talents.length !== loaded.talents.length || c.ribbons.length !== loaded.ribbons.length) return null
    if (c.equipped !== undefined && !loaded.equipped) return null
    if (Object.keys(loaded.results).length !== Object.keys(c.results).length) return null
    for (const id of levels) {
      if ((id < loaded.unlocked || loaded.cleared) && !loaded.results[id]) return null
      if (loaded.results[id] && id === loaded.unlocked && !loaded.cleared) return null
    }
    return loaded
  } catch {
    return null
  }
}
