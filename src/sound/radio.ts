// Atlas operations channel. Seconds in the control recording, duration, closed captions.
// Time ranges include a little quiet lead and tail around each radio cut.
export const comms = {
  seals: [0.15, 4.25, 'Protect the bombers. We need them to break those seals.'],
  inside: [4.58, 3.64, 'You’re inside the shield. Hit the hull!'],
  reset: [8.53, 4.97, 'Thirty seconds until their shield comes back. Take out the generators!'],
  permanent: [13.69, 3.96, 'Last generator down. That shield’s gone for good.'],
  cutOff: [17.85, 4.44, 'That’s their last launch bay. No more reinforcements.'],
  tracking: [22.58, 3.99, 'Flak on your approach. Knock out those turrets first.'],
  copilot: [26.79, 3.89, 'The copilot has the helm. Pick your firing position.'],
  atlasBay: [31.24, 4.11, 'Atlas lost the hangar. Protect our remaining bombers!'],
  lastWing: [35.59, 4.33, 'Last strike wing! Keep them alive, or we have to pull back.'],
  withdraw: [40.13, 1.6, 'We can’t breach the armor.'],
  airControl: [44.21, 3.98, 'They’re out of fighters. Bombers, begin your attack run.'],
  restored: [48.73, 3.7, 'Enemy shields are back up! Get in close!'],
  lance: [52.85, 3.6, 'They’re charging the lance! Hit the bridge!'],
  silenced: [56.96, 3.37, 'Bridge destroyed. The lance is offline.'],
  topside: [61.04, 4.13, 'Topside guns are down. Watch the ones underneath.'],
  coasting: [65.76, 3.47, 'Last engine out. She’s drifting.'],
  reduced: [69.72, 4.49, 'Generator destroyed. That’s cut their shield capacity.'],
  sister: [74.89, 4.04, 'Hangar destroyed. The other carrier’s still launching.'],
  behind: [79.56, 2.91, 'Enemy ace on your tail! Break!'],
  heading: [83.09, 3.54, 'Course confirmed. Moving to your mark.'],
  captured: [87.05, 3.64, 'That gun’s on our side. Make it count.'],
} as const
export const wing = {
  talon: [0.17, 3.82, 'Talon squadron just launched. Protect our bombers!'],
  elites: [4.21, 2.93, 'Three elite fighters, closing fast!'],
  cleared: [7.38, 3.34, 'That’s the last of Talon. Nice flying.'],
  opened: [15.23, 3.15, 'Armor breached! Aim for the generator.'],
  pierce: [18.65, 2.72, 'Core breach confirmed. Hit it!'],
  volley: [21.6, 3.22, 'The sky’s clear. Atlas, fire at will!'],
  salvo: [25.02, 2.79, 'Good hunting. Salvo away!'],
  siegeGun: [28.03, 3.92, 'Watch that corvette. Its siege gun can tear us apart.'],
  retaliation: [32.16, 3.9, 'Riftwing, the second carrier is launching a counterattack.'],
  surge: [36.2, 2.83, 'Ion surge! Get into the trench!'],
  another: [39.34, 4.49, 'Good work, Riftwing. Our strike wing is clear for another pass.'],
} as const
export const radio = {
  ...wing,
  ...comms,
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
export function channel(key: Callout) {
  return key in comms ? 'comms' : key in wing ? 'wing' : 'control'
}
