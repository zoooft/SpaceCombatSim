export type Side = 0 | 1
export type Level = 1 | 2 | 3 | 4
export type ShipClass = 'interceptor' | 'strike' | 'bomber' | 'gunship'
export const classes: ShipClass[] = ['interceptor', 'strike', 'bomber', 'gunship']
export const levels: Level[] = [1, 2, 3, 4]
export const SLOTS = 20
export const REBUILD = 55
export const RESPAWN = 4
export const STEP = 1 / 60

export interface ShipSpec {
  name: string
  code: string
  frame: string
  role: string
  primary: string
  secondary: string
  ability: string
  slots: number
  radius: number
  speed: number
  turn: number
  boost: number
  shield: number
  hull: number
  shot: number
  damage: number
  interval: number
  payload: number
  reload: number
  lockTime: number
}
export const ships: Record<ShipClass, ShipSpec> = {
  interceptor: {
    name: 'Interceptor',
    code: 'IX–03',
    frame: 'Kestrel',
    role: 'Outrun hostile aces. Shred shields with a concentrated ion burst.',
    primary: 'Pulse repeaters',
    secondary: 'Ion burst',
    ability: 'Afterburn surge',
    slots: 1,
    radius: 5.7,
    speed: 216,
    turn: 2.23,
    boost: 385,
    shield: 65,
    hull: 85,
    shot: 1190,
    damage: 14,
    interval: 0.069,
    payload: 4,
    reload: 3.4,
    lockTime: 0.28,
  },
  strike: {
    name: 'Strike Fighter',
    code: 'SF–07',
    frame: 'Meridian',
    role: 'Lead the attack with twin autocannons and guided missiles.',
    primary: 'Twin autocannons',
    secondary: 'Guided missiles',
    ability: 'Salvo fire',
    slots: 1,
    radius: 6.8,
    speed: 174,
    turn: 1.79,
    boost: 323,
    shield: 110,
    hull: 140,
    shot: 975,
    damage: 26,
    interval: 0.116,
    payload: 6,
    reload: 3,
    lockTime: 0.52,
  },
  bomber: {
    name: 'Torpedo Bomber',
    code: 'TB–12',
    frame: 'Osprey',
    role: 'Breach armor with heavy torpedoes. A rear turret covers your six.',
    primary: 'Siege cannons',
    secondary: 'Heavy torpedoes',
    ability: 'Cluster bombs',
    slots: 1,
    radius: 8.2,
    speed: 132,
    turn: 1.25,
    boost: 262,
    shield: 160,
    hull: 260,
    shot: 842,
    damage: 44,
    interval: 0.212,
    payload: 4,
    reload: 5.2,
    lockTime: 0.82,
  },
  gunship: {
    name: 'Assault Gunship',
    code: 'AG–91',
    frame: 'Bastion',
    role: 'Repair and overcharge the wing. Automatic turrets screen incoming missiles.',
    primary: 'Heavy lances',
    secondary: 'Siege rockets',
    ability: 'Fleet pulse',
    slots: 3,
    radius: 12.5,
    speed: 116,
    turn: 1.04,
    boost: 223,
    shield: 400,
    hull: 540,
    shot: 1060,
    damage: 61,
    interval: 0.155,
    payload: 8,
    reload: 2.8,
    lockTime: 0.61,
  },
}
export const distinctions = {
  1: { name: 'Ace hunter', objective: 'Defeat an enemy ace' },
  2: { name: 'Heavy hitter', objective: 'Destroy the enemy Gunship' },
  3: { name: 'Trench runner', objective: 'Fly the open reactor trench' },
  4: { name: 'Clean sweep', objective: 'Destroy the escort Warden' },
} as const
export const missions = {
  1: {
    name: 'Blockade Ambush',
    place: 'Pelagos',
    area: 'High orbit',
    color: '#64ceff',
    orders:
      'Strip the dreadnought’s primary shields. Keep the carrier Atlas alive while you break the blockade.',
  },
  2: {
    name: 'Twin Carriers',
    place: 'Cinder Reach',
    area: 'Ring plane',
    color: '#ffb465',
    orders:
      'The carriers share a shield repair link. Hit their hangars to break the link and slow their bomber wings.',
  },
  3: {
    name: 'Orbital Citadel',
    place: 'Silex',
    area: 'Polar drift',
    color: '#caa8ff',
    orders:
      'Overload the pylons, evade ion pulses and clear the defense rings. Fly the trench to the reactor.',
  },
  4: {
    name: 'Dreadnought Reckoning',
    place: 'Umbra',
    area: 'Total eclipse',
    color: '#ff6955',
    orders:
      'Strip the shields, guns and drives. Hit the bridge to silence the lance or race to destroy the core.',
  },
} as const

export function clamp(x: number, a = 0, b = 1) {
  return Math.max(a, Math.min(b, x))
}
export function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t
}
export function smooth(rate: number, dt: number) {
  return 1 - Math.exp(-rate * dt)
}
export function random(seed: number) {
  let state = seed | 0
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) | 0
    return (state >>> 0) / 4294967296
  }
}
