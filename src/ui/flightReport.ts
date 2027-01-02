import type { Battle } from '../game/battle'
import { missions, clamp } from '../game/data'
import type { Profile } from '../game/profile'
import { action, barTitle, clock, legend, mast, number } from './structure'
import { hullValue } from './telemetry'
import { cool, mint, hot, red, steel, bright, mono, Scope } from './scope'

const incoming = ['Cannon & ion fire', 'Missiles & ordnance', 'Flak & turrets', 'Collisions']
const sorties = ['Your fire', 'Allied pilots', 'Fleet & captured guns']
const weapons = ['Main guns', 'Ordnance', 'Auto turrets', 'Lance & arcs']
const arsenal = [cool, hot, mint, '#e8adff']
const paint = [hot, red, '#e8adff', steel]
const ship = [bright, cool, mint]

function chart(values: Float32Array, names: string[], colors: string[]) {
  const total = values.reduce((prev, next) => prev + next, 0)
  return names
    .map((label, i) => {
      const raw = values[i]
      const pct = total > 0 ? (raw * 100) / total : 0
      return `<li><span>${label}</span><i style="--amt:${pct.toFixed(2)}%;--tint:${colors[i]}"></i><b>${hullValue(Math.round(raw))}</b><small>${pct > 0 && pct < 1 ? '&lt;1' : pct > 99 && pct < 100 ? '&gt;99' : Math.round(pct)}%</small></li>`
    })
    .join('')
}

export function flightReport(profile: Profile, b: Battle) {
  const r = b.recorder
  const stage = missions[b.level]
  const totals = [
    ['Talon kills', b.cover.downed],
    ['Fleet salvos', b.cover.volleys],
    ['Seals broken', r.seals],
    ['Missiles evaded', r.shaken + r.outflown],
    ['Intercepts', b.combat.interceptions],
    ['Shield breaks', r.breaks],
  ]
  return `<section class="page screen recorder-page" aria-label="Flight recorder">
   ${mast('Flight recorder', profile, `<span class="micro outcome-label">${b.won ? 'Sector clear' : b.withdrawn ? 'Strike wing lost' : 'Atlas lost'} &nbsp; / &nbsp; ${clock(b.time)}</span>`)}
   <div class="record-scroll">
     <div class="record-head">
       <h1>${number(b.level)} &nbsp; ${stage.name}</h1>
       <div class="trace-readout"><b id="instant"></b><span class="micro" id="events"></span></div>
     </div>
     <div class="trace-key">
       <span style="--tint:${bright}">Hull <b id="vital-hull"></b></span>
       <span style="--tint:${cool}">Shield <b id="vital-shield"></b></span>
       <span style="--tint:${mint}">Atlas hull <b id="vital-atlas"></b></span>
       <span style="--tint:${hot}">Atlas shields <b id="vital-screen"></b></span>
       <span class="micro drag">Drag to inspect</span>
     </div>
     <section class="history">
       <canvas id="track"></canvas>
       <input type="range" min="0" value="${r.count - 1}" max="${r.count - 1}" step="1" aria-label="Inspect flight time" id="replay">
     </section>
     <div class="record-charts">
       <section>${barTitle('Damage taken · full mission')}<ul>${chart(r.hits, incoming, paint)}</ul>
       <p>Missiles &nbsp; / &nbsp; Shaken ${r.shaken} &nbsp; · &nbsp; Flown clear ${r.outflown} &nbsp; · &nbsp; Reflected ${r.reflected}</p></section>
       <section>
         <div class="record-index">${barTitle('Subsystem damage')}
           <button class="micro" data-action="chart" data-id="fleet" aria-pressed="true">Fleet</button>
           <button class="micro" data-action="chart" data-id="weapons" aria-pressed="false">Your weapons</button>
         </div>
         <div data-chart="fleet"><ul>${chart(r.siege, sorties, ship)}</ul>
           <p>Other hits &nbsp; / &nbsp; Shields ${hullValue(r.energy[0] + r.energy[1] + r.energy[2])} &nbsp; · &nbsp; Bare hull ${hullValue(r.plating[0] + r.plating[1] + r.plating[2])}</p>
         </div>
         <div data-chart="weapons" hidden><ul>${chart(r.weapons, weapons, arsenal)}</ul>
           <p>Secondary releases &nbsp; / &nbsp; Locked ${r.guided} &nbsp; · &nbsp; Unguided ${r.releases - r.guided}</p>
         </div>
       </section>
     </div>
     <dl class="record-numbers">${totals.map(([caption, value]) => `<div><dt class="micro">${caption}</dt><dd>${value}</dd></div>`).join('')}</dl>
   </div>
   <footer class="actions">
     <div class="legends micro">${legend('← →', 'Inspect timeline')}${legend('Q / E', 'Damage view')}</div><span class="spacer"></span>
     ${action('back', 'Flight report', 'back', 'Esc', true)}
   </footer></section>`
}

export function selectDamageChart(element: HTMLElement, view: string) {
  for (const button of element.querySelectorAll<HTMLButtonElement>('.record-index button'))
    button.setAttribute('aria-pressed', String(button.dataset.id === view))
  for (const chart of element.querySelectorAll<HTMLElement>('[data-chart]'))
    chart.hidden = chart.dataset.chart !== view
}

export function trace(b: Battle) {
  const range = document.querySelector<HTMLInputElement>('#replay')
  const canvas = document.querySelector<HTMLCanvasElement>('#track')
  if (!canvas || !range) return
  const d = new Scope(canvas)
  const w = canvas.clientWidth,
    h = canvas.clientHeight
  if (w < 10 || h < 10) return
  const ratio = clamp(window.devicePixelRatio || 1, 1, 2)
  canvas.width = Math.round(w * ratio)
  canvas.height = Math.round(h * ratio)
  const c = d.c
  c.scale(ratio, ratio)
  c.textBaseline = 'middle'
  const r = b.recorder
  const end = r.count - 1
  const n = clamp(range.valueAsNumber, 0, end)
  const text = (id: string, line: string) => {
    document.getElementById(id)!.textContent = line
  }
  const pct = (v: number) => Math.round(v * 100) + '%'
  text('vital-hull', pct(r.hull[n]))
  text('vital-shield', pct(r.shield[n]))
  text('vital-atlas', pct(r.carrier[n]))
  text('vital-screen', pct(r.screen[n]))
  text('instant', clock(r.time[n] + 0.001))
  text('events', r.kills[n] + ' kills    /    ' + r.loss[n] + ' losses    /    ' + r.salvos[n] + ' salvos')
  range.setAttribute('aria-valuetext', clock(r.time[n] + 0.001))
  const label = mono(w < 650 ? 10 : 12)
  const width = w - 65,
    top = 10,
    height = h - 34
  const x = (i: number) => 43 + (width * r.time[i]) / Math.max(r.time[end], 0.001)
  const y = (v: number) => top + height * (1 - v)
  const ticks = w > 930 ? 10 : w > 536 ? 7 : 4
  for (let j = 0; j <= ticks; j++) {
    const at = 43 + (width * j) / ticks
    d.line(at, top, at, h - 23, '#829eb237')
    d.text(clock((r.time[end] * j) / ticks + 0.001), at, h - 10, label, steel, 'center')
  }
  for (let j = 0; j <= 4; j++) {
    const at = y(j * 0.25)
    d.line(42, at, 43 + width, at, '#57759461')
    if (h > 111 || j % 2 === 0) d.text(j * 25 + '%', 35, at, label, steel, 'right')
  }
  for (let i = 1; i <= end; i++)
    if (r.loss[i] > r.loss[i - 1]) {
      d.line(x(i), top, x(i), top + height, '#ec575858', 2)
      d.diamond(x(i), top + height, 4.3, red, 1, true)
    }
  const draw = (data: Float32Array, shade: string, fine: boolean) => {
    c.lineWidth = fine ? 1.46 : 2.55
    c.strokeStyle = shade
    c.globalAlpha = fine ? 0.83 : 1
    c.beginPath()
    for (let i = 0; i <= end; i++) c.lineTo(x(i), y(data[i]))
    c.stroke()
    c.globalAlpha = 1
    d.dot(x(n), y(data[n]), 4.1, shade)
  }
  d.line(x(n), top, x(n), top + height, '#ffffffbf', 1.56)
  draw(r.screen, hot, true)
  draw(r.shield, cool, true)
  draw(r.hull, bright, false)
  draw(r.carrier, mint, false)
}
