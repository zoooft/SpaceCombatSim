import { available, canBuy, tree, loadout, type Profile, type Talent } from '../game/profile'
import { icon } from './icons'
import { action, legend, mast } from './structure'

const paths: Record<Talent, string> = {
  cascade: 'M21 3 8 21h9l-5 16 18-23H19ZM6 10l-3 7h4M28 23h7l-5 8',
  swarm: 'M20 2l4 9v12h-8V11ZM6 9l4 5v10H3V14Zm28 0 3 5v10h-7V14ZM6 28v5m14-6v10m14-9v5',
  breach: 'M16 4 4 11v18l12 7-3-8 6-5-6-5 6-5ZM24 4l12 7v18l-12 7 4-10-6-4 6-5-6-5ZM5 12l7 4m23-4-5 4',
  rail: 'M4 36 35 5M5 28 14 9l3 7 8-13M13 35l19-9-7-3 12-9',
  skim: 'M4 24 19 7l17 17-16-6ZM3 31h7m4 0h12m4 0h7M9 25v2m21-2v2',
  drift: 'M33 6 23 30l-4-10-11-3ZM13 23 4 32m12-5-6 8m8-4-3 5',
  reflect: 'M32 19 19 6 5 19h9v6a9 9 0 0 0 9 9h12l-9-5a4 4 0 0 1-2-4v-6ZM8 25H3m7 7H5',
  revive: 'M21 4v5M10 8l3 4M5 18h5m21-1h5M28 12l4-4M8 28l4-5a9 9 0 0 1 17 0l4 5ZM5 32h30M13 36h14',
  link: 'M20 32V20M6 12l14 8 14-8M20 4 7 11v16l13 8 13-8V11ZM15 21l5 3 5-3',
  escort: 'M20 2 13 18l7-3 7 3ZM8 19 2 33l6-3 6 3Zm24 0-6 14 6-3 6 3ZM20 21v13',
  hack: 'M7 6h26v18l-13 12L7 24ZM16 13l-5 5 5 4m8-9 5 5-5 4m-4-9v13',
  drones:
    'M20 9 30 20 20 31 10 20ZM13 5a16 16 0 0 1 21 8M6 27a16 16 0 0 0 21 8M2 15l4-4 4 4-4 4Zm28 10 4-4 4 4-4 4Z',
}
function glyph(id: Talent, tier = false) {
  return `<svg viewBox="0 0 80 86" aria-hidden="true" class="perk-symbol" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round">
    <path d="M40 2 75 22 75 64 40 84 5 64 5 22Z" stroke-width="1" fill="#071324" />
    <path d="M40 8 70 25 70 61 40 78 10 61 10 25Z" fill="currentColor" fill-opacity=".108" stroke-opacity=".51" />
    <path d="M6 41V23L22 13M58 73 74 63V46" stroke-width="3"/>
    ${tier ? '<path d="M1 37v16m78-16v16M40 8l4 4-4 4-4-4Z" stroke-width="2" fill="currentColor"/>' : ''}
    <g transform="translate(19 22) scale(1.05)" stroke-width="2.55" stroke-linecap="round">
      <path d="${paths[id]}"/>
    </g>
  </svg>`
}
const ranks = ['I', 'II', 'III', 'IV']
export function nextTalent(profile: Profile): Talent {
  const p = profile.progress
  for (const branch of tree) for (const perk of branch.path) if (canBuy(p, perk.id)) return perk.id
  return p.talents[p.talents.length - 1] || 'cascade'
}
export function talents(profile: Profile, selected: Talent, live: boolean) {
  const p = profile.progress
  const points = available(p)
  const route = tree.find((branch) => branch.path.some((item) => item.id === selected))!
  const index = route.path.findIndex((t) => t.id === selected)
  const perk = route.path[index]
  const parent = route.path[index - 1]
  const blocked = !!parent && !p.talents.includes(parent.id)
  const owned = p.talents.includes(selected)
  const chosen = loadout(p)
  const active = chosen[index] === selected
  const swaps = tree.find((group) => group.path[index].id === chosen[index])?.path[index]
  const enough = points >= perk.cost
  const status = active
    ? 'Equipped'
    : blocked
      ? 'Requires ' + parent.name
      : !owned && !enough
        ? 'Need ' + (perk.cost - points) + ' more TP'
        : swaps
          ? 'Replaces ' + swaps.name
          : 'Available'
  const balance = `<div class="loadout-rule micro">One active talent per tier <b>${chosen.length} / 4</b></div><div class="balance">${icon('node')} <strong>${points} TP</strong> <span class="micro">Available</span></div>`
  return `<section class="page screen talent" aria-label="Talent tree">
    ${mast('Talents', profile, balance, live ? '<span class="micro dock-title">Live battle</span>' : '')}
    <div class="perk-focus" style="--track:${route.theme}">
      <div class="medallion">${glyph(selected, index === 3)}</div>
      <div class="overline micro">${route.title} &nbsp; / &nbsp; Tier ${ranks[index]}${index === 3 ? ' · Keystone' : ''}</div>
      <h1>${perk.name}</h1>
      <p>${perk.description}</p>
      <div class="constraint">${active ? icon('check') : blocked ? icon('lock') : icon('node')}<span class="micro">${status}</span><span class="spacer"></span><strong>${owned ? (active ? '' : 'Free') : perk.cost + ' TP'}</strong></div>
      <button class="action buy primary" data-action="buy" data-id="${perk.id}" ${(!active && owned) || canBuy(p, selected) ? '' : 'disabled'}>
        ${icon(active ? 'check' : owned ? 'reload' : 'plus')}${active ? 'Equipped' : owned ? 'Equip talent' : 'Unlock & equip'}<kbd>Enter</kbd><span class="slashes"></span>
      </button>
    </div>
    <div class="routes">
      ${tree
        .map(
          (branch, j) => `<div class="track" style="--track:${branch.theme}" data-branch="${j}">
        <h2>${branch.title}</h2>
        ${branch.path
          .map((item, i) => {
            const has = p.talents.includes(item.id),
              on = chosen[i] === item.id,
              can = canBuy(p, item.id)
            return `<button class="perk ${on ? 'trained' : has ? 'standby' : can ? 'available' : 'blocked'} ${i === 3 ? 'crown' : ''}"
            data-action="perk" data-id="${item.id}" aria-label="${item.name} · ${on ? 'Equipped' : has ? 'Unlocked' : item.cost + ' TP'}"
            aria-pressed="${item.id === selected}">
            <span class="sigil">${j === 0 ? '<i class="tier-number">' + ranks[i] + '</i>' : ''}${glyph(item.id, i === 3)}
              <span class="perktag">${on ? icon('check') : has ? icon('reload') : i > 0 && !p.talents.includes(branch.path[i - 1].id) ? icon('lock') : item.cost}</span>
            </span>
            <span class="perk-name">${item.name}</span>
          </button>`
          })
          .join('')}
      </div>`,
        )
        .join('')}
    </div>
    <div class="actions">
      <div class="legends micro">${legend('← ↑ ↓ →', 'Navigate')}${legend('Esc', 'Back')}</div>
      <div class="spacer"></div>
      ${
        live
          ? '<span class="micro respec-hint">Respec between missions</span>'
          : `<button class="action outline" data-action="reset" ${p.talents.length ? '' : 'disabled'}>${icon('reload')}Free respec</button>`
      }
      ${action('back', 'Return to hangar', 'back')}
    </div>
  </section>`
}
