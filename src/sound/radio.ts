// Atlas operations channel. Seconds in the control recording, duration, closed captions.
export const radio = {
  blockade: [0.09, 4.18, 'Riftwing, you’re clear to launch. Bring down the dreadnought’s shields.'],
  jump: [4.49, 3.18, 'Shields are down. They’re spooling up for a jump!'],
  corvette: [7.89, 3.18, 'We’ve lost the flagship. Finish that corvette.'],
  carriers: [11.29, 4.28, 'Two carriers, covering each other. Take out their hangars.'],
  oneLeft: [15.79, 3.38, 'One carrier down. All wings, converge on the last one.'],
  citadel: [19.39, 3.98, 'Watch the defense rings. Hit the shield pylons first.'],
  trench: [23.59, 3.88, 'The trench is open! Get in there and hit that reactor!'],
  reckoning: [27.69, 4.58, 'There she is again. Take out her shields and cut those engines.'],
  pinned: [32.49, 3.48, 'Engines disabled. She’s not getting away this time.'],
  exposed: [36.19, 1.69, 'The core is exposed.'],
  core: [36.19, 3.58, 'The core is exposed. Give it everything you’ve got!'],
  clear: [39.99, 3.08, 'Target destroyed. All flights, return to base.'],
  victory: [43.29, 5.48, 'The dreadnought is gone. The passage is clear. Bring them home, Riftwing.'],
  bombers: [48.99, 3.68, 'Incoming bombers! Keep them off our carrier.'],
  breach: [52.89, 3.18, 'Atlas is taking heavy fire. We need cover!'],
  ace: [56.29, 3.08, 'We’ve got an ace on scope. Watch your six.'],
  flak: [59.59, 3.08, 'Flak grid offline. Bombers, you’re clear.'],
  rival: [62.89, 2.68, 'Enemy gunship inbound.'],
  shield: [65.79, 2.98, 'Their shields are down. Press the attack.'],
  lost: [68.99, 3.78, 'The carrier is lost. All wings, fall back.'],
  beam: [72.99, 3.38, 'They’re charging the main battery. Shut it down!'],
} as const

export type Callout = keyof typeof radio
