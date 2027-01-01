export type Side = 0 | 1
export type Level = 1 | 2 | 3 | 4
export type ShipClass = 'interceptor' | 'strike' | 'bomber' | 'gunship'
export const classes: ShipClass[] = ['interceptor', 'strike', 'bomber', 'gunship']
export const levels: Level[] = [1, 2, 3, 4]
export const SLOTS = 20
export const REBUILD = 55
export const RESPAWN = 4
export const STEP = 1 / 60
// A single world-space limit for flight, AI, approach cues and tactical charts.
export const PERIMETER = 10400
export const ATLAS_Z = 3180
export const BRACE_COOLDOWN = 12
export const BRACE_DURATION = 2.6
export const SHIELD_DELAY = 6.25
export const DOCK_RADIUS = 51

// x, y, z, scale and aft-facing flag for each independent gun mount.
// Shared by the mesh, lead solution and muzzle flash.
export const bomberMount = [0, 2.17, 5.32, 1.26, true] as const
export const gunshipMounts = [
  [7.36, 2.77, -2.11, 1.38, false],
  [11.54, 2.38, 4.7, 1.15, true],
] as const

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
    role: 'Hunt aces. Ion fire disrupts fighters but barely marks heavy armor.',
    primary: 'Pulse repeaters',
    secondary: 'Ion burst',
    ability: 'Afterburn surge',
    slots: 1,
    radius: 5.7,
    speed: 236,
    turn: 2.41,
    boost: 436,
    shield: 76,
    hull: 104,
    shot: 1270,
    damage: 12,
    interval: 0.069,
    payload: 4,
    reload: 3.4,
    lockTime: 0.28,
  },
  strike: {
    name: 'Strike Fighter',
    code: 'SF–07',
    frame: 'Meridian',
    role: 'Hunt bombers or strip corvette armor with guided salvos.',
    primary: 'Twin autocannons',
    secondary: 'Guided missiles',
    ability: 'Salvo fire',
    slots: 1,
    radius: 6.8,
    speed: 176,
    turn: 1.83,
    boost: 333,
    shield: 125,
    hull: 175,
    shot: 1025,
    damage: 16,
    interval: 0.116,
    payload: 6,
    reload: 3,
    lockTime: 0.52,
  },
  bomber: {
    name: 'Torpedo Bomber',
    code: 'TB–12',
    frame: 'Osprey',
    role: 'Break capital armor with torpedoes. Slow turns, rear turret.',
    primary: 'Siege cannons',
    secondary: 'Heavy torpedoes',
    ability: 'Cluster bombs',
    slots: 1,
    radius: 8.2,
    speed: 104,
    turn: 1.12,
    boost: 203,
    shield: 195,
    hull: 330,
    shot: 835,
    damage: 21,
    interval: 0.212,
    payload: 4,
    reload: 6.2,
    lockTime: 0.82,
  },
  gunship: {
    name: 'Assault Gunship',
    code: 'AG–91',
    frame: 'Bastion',
    role: 'Repair the fleet. Strafe and brace for impact. No rolls.',
    primary: 'Heavy lances',
    secondary: 'Siege rockets',
    ability: 'Fleet pulse',
    slots: 3,
    radius: 12.5,
    speed: 76,
    turn: 0.8,
    boost: 158,
    shield: 720,
    hull: 1160,
    shot: 970,
    damage: 36,
    interval: 0.155,
    payload: 8,
    reload: 3.9,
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
