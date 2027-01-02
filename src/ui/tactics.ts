import type { Profile } from '../game/profile'
import { ships } from '../game/data'
import { BOMB_RANGE } from '../game/bombs'
import { FIELD_RESET } from '../game/capital'
import { THREAT_RANGE } from '../game/flight'
import { action, barTitle, legend, mast, number } from './structure'
import { icon } from './icons'

// Vector cutaways share the same HUD colors and icon shapes. They remain
// legible at any graphics preset, even while the live battle is paused.
const skiff =
  '<path d="M-25-2-39-7H-30L-8-5 3-9 13-8 19-3 33 1 26 4H5L-15 8H-29L-22 3H-27Z" fill="#143c57" stroke="#a5eaff" stroke-width="1.5"/><path d="M-27 1H-44M-29 3H-37" stroke="#68dfff" stroke-width="2.3"/><path d="M6-7 13-6 18-3H6Z" fill="#92ebff"/>'
const field = `
  <path d="M0 155Q95 -25 342 46V165H0Z" fill="#ff313710" />
  <path d="M0 155Q95 -25 342 46" stroke="#fe776b" stroke-width="9" opacity=".14" />
  <path d="M0 155Q95 -25 342 46" stroke="#ff8475" stroke-width="2" />
  <path d="M53 156 94 143H156L177 131H212L235 117H301L338 125V172H53Z" fill="#422131" stroke="#d55754" stroke-width="1.6"/>
  <path d="M90 161H121L140 151H205L226 140H333 M244 129H292 M76 154H121" stroke="#d97665" opacity=".67"/>
  <path d="M239 116V105L246 99H251A17 17 0 0 1 285 99H289L296 105V116Z" stroke="#ff9773" stroke-width="2" fill="#88372b"/>
  <circle cx="268" cy="99" r="10" fill="#ff924f"/><circle cx="268" cy="99" r="5" fill="#fff5c9"/>
  <path class="flow" d="M-18 7C60 4 90 70 165 86" stroke="#66dfff" stroke-width="1.5" stroke-dasharray="8 7"/>
  <g transform="translate(166 84)rotate(6) scale(.92)">${skiff}</g>
  <path d="M204 89L221 90M231 91 252 93" stroke="#a7fff3" stroke-width="2.6"/>
  <path d="M113 52L132 31M150 44L162 16M317 137 325 137M315 144H325" stroke="#a2a6c8"/>
  <text x="173" y="18" fill="#ff9985">SHIELD</text>
  <text x="41" y="126" fill="#82e9ff">FLY INSIDE</text>
  <text x="218" y="73" fill="#ffd099">GENERATOR</text>`
const drop = `
  <path d="M0 149H71L87 134H127L136 142H220L233 134H320L342 142V172H0Z" fill="#352633" stroke="#bc6860"/>
  <path d="M2 155H70M98 149H120L136 160H221L238 147H309" stroke="#e77f72" stroke-width="1.2" opacity=".67"/>
  <path d="M240 134V116H283V134M246 116V107L261 102L276 107V116" fill="#642e36" stroke="#fa8766" stroke-width="1.9"/>
  <path d="M250 108L230 92M256 106L236 90" stroke="#efae8e" stroke-width="4"/>
  <path d="M5 43H338" stroke="#7299ac" stroke-width="1.3" stroke-dasharray="2 6"/>
  <g transform="translate(62 41)scale(1.04)">${skiff}</g>
  <path class="flow" d="M61 51Q145 120 262 115" stroke="#69ffda" stroke-width="2.2" stroke-dasharray="8 6"/>
  <path d="M152 24 176 24 193 46M311 117H283" stroke="#99bed8"/>
  <text x="188" y="23" fill="#bcdeed">FLIGHT PATH</text>
  <text x="88" y="118" fill="#7affe1">DROP ARC</text>
  <circle cx="262" cy="115" r="15" stroke="#68ffd9" stroke-width="1.7"/>
  <path d="M262 95V107M262 123V135M242 115H254M270 115H282" stroke="#82ffe1" stroke-width="2.2"/>
  <circle cx="262" cy="115" r="3" fill="#f8ffed"/>`

const helm = `
  <ellipse cx="170" cy="96" rx="142" ry="52" fill="#17446a25" stroke="#5186a2" stroke-dasharray="4 6"/>
  <path d="M126 83 73 75 49 86V116L72 123 97 120 128 138H186L246 121H263L289 110V89L268 78H229L192 68H150Z" fill="#0b2945" stroke="#8ad7fa" stroke-width="1.7"/>
  <path d="M210 81H250L270 91H217Z" fill="#78d4d4"/>
  <path d="M58 92H27M58 100H16M58 108H33" stroke="#60ceff" stroke-width="3"/>
  <path d="M112 83V72L99 67 87 72V83M213 80V69L200 64 188 69V80" stroke-width="2" fill="#0e1c2c" stroke="#89dbf4"/>
  <path d="M93 72 61 56M209 71 240 52" stroke="#c8e6fe" stroke-width="3"/>
  <path d="M104 104 123 118H215L233 105H267M141 99V111M151 99V111M161 99V111M171 99V111" stroke="#5699b8" stroke-width="2"/>
  <circle cx="200" cy="70" r="17" stroke="#76f8d8" stroke-width="1.6"/>
  <circle cx="98" cy="74" r="17" stroke="#ffcb72" stroke-width="1.6"/>
  <path d="M98 57V31H46M200 53V26H237" stroke="#b7d6ff"/>
  <text x="50" y="22" fill="#ffcc72">AFT · 3</text>
  <text x="246" y="30" fill="#76f8d8">BOW · 2</text>
  <text x="114" y="164" fill="#85deff">COPILOT ROUTE</text>
  <path d="M298 111 322 100 298 89 303 100Z" stroke="#7de5ff" fill="#2facc556"/>`

export function tactics(profile: Profile, tabs: string) {
  const plates = [
    [
      'Field entry',
      field,
      'Cross the shield',
      'Hits from outside drain the field. Fly inside for direct damage to the hull, guns and generators.',
      'Each generator powers an equal share. A drained field returns after <b>' +
        FIELD_RESET +
        's</b> at the surviving capacity. Break all emitters to keep it down.',
    ],
    [
      'Siege bomber',
      drop,
      'Lead the drop',
      'The arc bends away from your belly. Bank to rotate it. The cross marks the first impact. A free drop carries your drift.',
      'Hold a clear system in the ring for <b>' +
        ships.bomber.lockTime +
        's</b> within <b>' +
        (BOMB_RANGE / 1000).toFixed(2) +
        ' km</b>. Drop on green. The path is fixed at release. Clear flak before the run.',
    ],
    [
      'Heavy gunship',
      helm,
      'Take a turret',
      '<b>Z</b> swaps with the copilot. <b>V</b> switches guns. Use <b>1</b> to fly. Fire cannons at fighters and rockets at armor. Hold <b>Space</b> to zoom.',
      'Target a contact and press <b>N</b> to approach, or click the map to set a waypoint. Adjust orbit with <b>W / S</b>. Aim independently.',
    ],
  ]
  return `<section class="page screen handbook tactics${profile.settings.reducedMotion ? ' still' : ''}" aria-label="Combat tactics">
    ${mast('Flight controls', profile, tabs)}
    <div class="guides lessons">
      ${plates
        .map(
          ([topic, drawing, title, first, second], i) => `<article class="control-block">
        ${barTitle(number(i + 1) + ' &nbsp; / &nbsp; ' + topic)}
        <svg class="training-plate" viewBox="0 0 342 174" aria-hidden="true" fill="none">
          <path d="M1 12V1H12M330 1H341V12M1 162V173H12M330 173H341V162" stroke="#80a5c0"/>
          ${drawing}
        </svg>
        <h2>${title}</h2>
        <p>${first}</p>
        <p>${second}</p>
       </article>`,
        )
        .join('')}
    </div>
    <div class="tips">
      <div>${icon('target')}<p>Radar flags attackers inside <b>${THREAT_RANGE / 1000} km</b>. Use <b>T</b> to find pursuers or <b>X</b> to hunt Talon. Their aces target our bombers.</p></div>
      <div>${icon('shield')}<p>Only Atlas and allied bombers break <b>gold seals</b>. Clear fighters to earn salvos. Destroy all enemy bays to end launches.</p></div>
    </div>
    <footer class="actions">
     <div class="legends micro">${legend('Esc', 'Return')}</div>
     <span class="spacer"></span>${action('settings', 'Settings', 'settings')}${action('back', 'Back', 'back', '', true)}
    </footer>
   </section>`
}
