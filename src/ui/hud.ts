import { Vector3 } from 'three'
import type { BattleView } from '../art/battleview'
import type { Mixer } from '../sound/mixer'
import type { PilotInput } from '../input'
import { clamp, missions } from '../game/data'
import type { HitLayer } from '../game/actors'
import type { Battle } from '../game/battle'
import { recallTime } from '../game/flight'
import { Scope, bright, body, cool, dark, font, hot, line, md, mint, red, sm, steel, white } from './scope'
import { Targeting } from './targeting'
import { armament, flight, objectives } from './instruments'
import { flightHint } from './guidance'
import { tactical } from './tactical'
import { navigation } from './navigation'

const radio = body(16),
  tip = body(14),
  toast = font(22),
  warning = font(23),
  cine = font(32)
const area = '#030b18cc'
const message = '#c9def2'
type Tone = 'danger' | 'normal' | 'reward'
type Flash = { msg: string; tone: Tone; life: number; text: string; width: number; valid?: () => boolean }
const direction = new Vector3()

/** One transparent, full-resolution vector layer. Frame-independent timers
 * keep hit confirmation and warnings in sync with the physics timeline. */
export class HUD extends Scope {
  private notices: Flash[] = Array.from({ length: 3 }, () => ({
    msg: '',
    tone: 'normal',
    life: 0,
    text: '',
    width: 0,
  }))
  private salvo = 0
  private striking = 0
  private contact: HitLayer = 'craft'
  private hit = 0
  private kill = 0
  private injury = 0
  private shield = false
  private lastHurt = new Vector3()
  private critical = 0
  private clock = 0
  private lastHelp = 0
  private lastContext = -1
  private lastLine = ''
  private lineWidth = 0
  private help = ''
  readonly sight = new Targeting()
  reset() {
    this.salvo =
      this.striking =
      this.hit =
      this.kill =
      this.injury =
      this.critical =
      this.clock =
      this.lastHelp =
        0
    this.lastLine = this.help = ''
    for (const f of this.notices) {
      f.life = 0
      f.valid = undefined
    }
  }
  notice(msg: string, tone: Tone = 'normal', valid?: () => boolean) {
    for (const slot of this.notices)
      if (slot.life > 0 && slot.msg === msg) {
        slot.life = 2.48
        slot.valid = valid
        return
      }
    const last = this.notices.pop()!
    this.notices.unshift(last)
    last.life = tone === 'reward' ? 3.39 : 2.69
    last.msg = msg
    last.valid = valid
    last.text = msg.toUpperCase()
    this.c.font = toast
    last.width = this.c.measureText(last.text).width
    last.tone = tone
  }
  confirm(kill: boolean, amount: number, layer: HitLayer) {
    if (layer !== 'craft') {
      if (this.striking <= 0 || this.contact !== layer) this.salvo = 0
      this.contact = layer
      this.salvo += amount
      this.striking = 0.56
    }
    this.hit = 1
    if (kill) this.kill = 1
  }
  hurt(intensity: number, from: Vector3, shield: boolean, p: Vector3) {
    this.injury = clamp(intensity * 1.3 + 0.43)
    this.shield = shield
    this.lastHurt.subVectors(from, p).normalize()
  }
  tick(b: Battle, dt: number) {
    this.clock += dt
    this.striking -= dt
    this.hit = Math.max(0, this.hit - dt * 6.51)
    this.kill = Math.max(0, this.kill - dt * 3.13)
    this.injury = Math.max(0, this.injury - dt * 2.51)
    this.critical = clamp(this.critical + dt * (b.player.ratio < 0.27 ? 1.62 : -1.54))
    for (const f of this.notices) {
      if (f.life <= 0) continue
      f.life = f.valid && !f.valid() ? 0 : f.life - dt
      if (f.life <= 0) f.valid = undefined
    }
  }
  draw(view: BattleView, input: PilotInput, audio: Mixer) {
    const b = view.battle,
      cam = view.camera
    this.begin(view.projection, cam.projectionMatrix.elements[5], input.touch)
    if (view.effects.glare > 0 && !b.settings.reducedMotion)
      this.rect(0, 0, this.w, this.h, 'rgba(177,232,255,' + view.effects.glare.toFixed(3) + ')')
    if (b.phase !== 'combat') {
      this.cutscene(b, audio)
      return
    }
    if (!b.controlsEnabled) return
    const pad = input.guide === 'controller'
    if (input.tactical) {
      tactical(this, b, input.plot, pad)
      return
    }
    if (b.flight.crossing > 0 && !b.settings.reducedMotion) this.crossing(b)
    this.edges(b)
    if (view.chase.nose && !input.rear && !b.gunner.active) navigation(this, b)
    let noticeCount = 0
    for (const n of this.notices) if (n.life > 0) noticeCount++
    const end = noticeCount ? this.noticeTop(b) + (this.touch ? 0 : 28 * (noticeCount - 1)) : 0
    this.sight.draw(this, view, input, this.clock, this.hit, this.kill, end)
    if (!input.rear && this.striking > 0 && b.player.overheat <= 0 && b.flight.terrainETA > 1.87) {
      const amount = this.salvo
      const label = amount < 0.1 ? '< 0.1' : amount < 10 ? amount.toFixed(1) : String(Math.round(amount))
      const sy = this.sight.sy + 50
      this.c.globalAlpha = clamp(this.striking * 5)
      const target = this.contact === 'shield' ? 'FIELD' : this.contact === 'hull' ? 'HULL' : 'SYS'
      const color =
        this.contact === 'shield' ? cool : amount < 1 ? hot : this.contact === 'hull' ? mint : bright
      this.text(target + '  −' + label, this.sight.sx, sy, sm, color, 'center', true)
      this.c.globalAlpha = 1
    }
    objectives(this, b, pad)
    flight(this, b)
    armament(this, b, pad)
    this.messages(b)
    this.warnings(b, pad)
    this.tips(b, input)
    this.radio(audio, b)
  }
  /** A short sequence of hexagonal light bands at the field boundary.
   * Keep the sight picture clear. The shell itself is rendered in 3D. */
  private crossing(b: Battle) {
    const k = b.flight.crossing,
      entering = !!b.flight.field
    const t = 1 - k
    const c = this.c
    c.save()
    c.globalAlpha = k * k * (entering ? 0.45 : 0.23)
    this.rect(0, 0, this.w, this.h, this.fieldSweep)
    c.translate(this.cx, this.cy)
    c.scale(this.cx / this.cy, 1)
    c.rotate(Math.PI / 6)
    c.strokeStyle = entering ? '#98fcff' : '#78acd8'
    const radius = this.cy * (0.45 + 1.22 * Math.sqrt(t))
    for (let i = 0; i < 4; i++) {
      const r = radius - i * 26
      if (r < 96) continue
      c.beginPath()
      for (let j = 0; j <= 6; j++) {
        const a = (j * Math.PI) / 3
        c.lineTo(r * Math.cos(a), r * Math.sin(a))
      }
      c.globalAlpha = k * k * (0.38 - i * 0.084)
      c.lineWidth = i ? 1.4 : 3.5
      c.stroke()
    }
    c.restore()
  }
  private edges(b: Battle) {
    const k = this.injury,
      t = this.clock
    const warning = Math.max(this.critical * (0.165 + 0.059 * Math.sin(6 * t)), k * 0.32)
    if (warning > 0.01) {
      const c = this.c
      c.globalAlpha = warning
      this.rect(0, 0, this.w, this.h, this.shield && !this.critical ? this.shieldDamage : this.damage)
      c.globalAlpha = 1
    }
    if (k > 0.01) {
      direction.copy(this.lastHurt)
      const a = Math.atan2(-direction.dot(b.flight.sightUp), direction.dot(b.flight.sightRight))
      const x = this.cx + Math.cos(a) * 119,
        y = this.cy + Math.sin(a) * 119
      this.c.globalAlpha = k
      this.arc(this.cx, this.cy, 111, dark, 7, a - 0.23, a + 0.23)
      this.arc(this.cx, this.cy, 111, this.shield ? cool : red, 4, a - 0.23, a + 0.23)
      this.dot(x, y, 2, this.shield ? cool : red)
      this.c.globalAlpha = 1
    }
  }
  private warnings(b: Battle, pad: boolean) {
    const f = b.flight,
      p = b.player
    let title = '',
      hue = red,
      detail = ''
    const minimal = this.touch || this.small
    const heavy = p.kind === 'gunship'
    const evade = (this.touch ? '' : pad ? 'A   ' : 'E   ') + (heavy ? 'BRACE' : 'EVADE')
    const etaHit = f.terrainETA
    if (etaHit <= 1.87 && !f.outOfBounds) {
      const danger = etaHit < 1.12
      const color = danger ? (this.clock % 0.304 < 0.22 ? red : '#ffa984') : hot
      const x = this.sight.sx,
        y = this.sight.sy + 67
      const msg =
        (b.gunner.active ? 'DIVERT' : danger ? 'PULL UP' : 'HULL AHEAD') + '   ' + etaHit.toFixed(1) + 's'
      this.slant(x - 84, y - 13, 168, 26, dark, 7)
      this.text(msg, x, y, md, color, 'center')
      for (let sign = -1; sign < 2; sign += 2) {
        for (let i = 0; i < (danger ? 2 : 1); i++) {
          const u = x + (93 + i * 10) * sign
          this.line(u, y - 6, u + 7 * sign, y, color, 2.4)
          this.line(u + 7 * sign, y, u, y + 6, color, 2.4)
        }
      }
    }
    if (f.outOfBounds) {
      title = 'RETURNING TO COMBAT'
    } else if (f.recall > 0) {
      title = 'RETURN TO ATLAS'
      hue = cool
    } else if (f.incoming > 0) {
      title = f.incoming > 1 ? f.incoming + ' MISSILES INBOUND' : 'MISSILE INBOUND'
      detail =
        (Math.ceil(f.eta * 10) * 0.1).toFixed(1) +
        's   /   ' +
        (p.brace > f.eta ? 'BRACED' : p.evadeCd > 0 ? 'BREAK LINE OF SIGHT' : evade)
    } else if (f.warning > 0.07) {
      title = 'ENEMY LOCK'
      hue = hot
    } else if (b.encounter.pulseETA <= 3.4) {
      const eta = Math.max(0, b.encounter.pulseETA)
      title = 'ION PULSE   ' + eta.toFixed(1) + 's'
      hue = eta < 0.72 ? hot : '#dbafff'
      detail =
        p.brace > eta
          ? 'BRACED'
          : p.evadeCd > eta
            ? 'SHELTER IN THE TRENCH'
            : eta < (heavy ? 1.6 : 0.72)
              ? evade + ' NOW'
              : heavy
                ? 'TIME YOUR BRACE'
                : 'TIME YOUR EVADE'
    } else if (b.encounter.charging && b.encounter.lanceTime < 4.5) {
      title = 'LANCE CHARGING'
      detail = 'DISABLE THE BRIDGE'
    } else if (b.ai.flakOnPilot > 0 && !b.flight.nearBay) {
      title = 'TRACKING FLAK'
      detail = this.touch ? 'CYCLE SYSTEMS' : (pad ? '←' : 'H') + '   TARGET TURRET'
      hue = hot
    } else if (this.critical > 0.36 && this.clock % 5 < 1.98) {
      title = 'HULL CRITICAL'
      detail = this.touch ? 'HOLD DOCK' : pad ? 'HOLD ↓ TO RETURN' : 'HOLD G TO RETURN'
    } else if (f.nearBay && p.ttl > 3) {
      title = 'ATLAS  /  REARM BAY'
      detail = 'FLY THROUGH THE BLUE GATE'
      hue = cool
    } else if (b.encounter.sheltered && !b.enemy.coreOpen) {
      title = 'SHELTERED'
      hue = mint
    } else if (f.skim || p.overdrive > 0) {
      title = f.skim ? 'HULL SKIMMER' : 'OVERDRIVE  ·  ' + Math.ceil(p.overdrive) + 's'
      hue = mint
    }
    if (!title) return
    const threat = title === 'ENEMY LOCK' || (f.incoming > 0 && title.endsWith('INBOUND'))
    if (threat) {
      direction.subVectors(f.threatPos, p.p).normalize()
      const right = direction.dot(b.flight.sightRight),
        up = direction.dot(b.flight.sightUp),
        forward = direction.dot(b.flight.sightDir)
      const a =
        right * right + up * up < 0.007 ? Math.PI * (forward < 0 ? 0.5 : -0.5) : Math.atan2(-up, right)
      const x = this.sight.sx,
        y = this.sight.sy
      const r = forward < -0.35 ? 143 : 125
      const tone = f.incoming ? red : hot
      this.arc(x, y, r, dark, 6.25, a - 0.21, a + 0.21)
      this.arc(x, y, r, tone, 3.5, a - 0.21, a + 0.21)
      const px = x + (r + 13) * Math.cos(a),
        py = y + (r + 13) * Math.sin(a)
      this.line(px, py, x + r * Math.cos(a - 0.064), y + r * Math.sin(a - 0.064), tone, 3.35)
      this.line(px, py, x + r * Math.cos(a + 0.064), y + r * Math.sin(a + 0.064), tone, 3.35)
      if (!minimal && forward < -0.58) {
        this.text('AFT', px + 21 * Math.cos(a), py + 15 * Math.sin(a), sm, tone, 'center', true)
      }
    }
    const y = this.cy - (minimal ? this.h * 0.237 : this.h * 0.226)
    const width = Math.max(179, title.length * 11 + 28, detail.length * 7.8)
    this.slant(this.cx - width / 2, y - 16, width, detail || f.recall || f.warning ? 54 : 34, area)
    this.text(title, this.cx, y + 2, warning, hue, 'center')
    if (detail) this.text(detail, this.cx, y + 24, sm, bright, 'center')
    if (f.recall || (title === 'ENEMY LOCK' && f.warning > 0.07 && !f.incoming)) {
      this.rect(this.cx - width * 0.41, y + 24, width * 0.82, 4, line)
      this.rect(
        this.cx - width * 0.41,
        y + 24,
        width * 0.82 * (f.recall ? clamp(f.recall / recallTime) : f.warning),
        4,
        hue,
      )
    }
    if (threat && f.incoming) {
      const color = this.clock % 0.37 < 0.22 ? red : '#ffbaa4'
      this.line(this.cx - width * 0.5, y - 12, this.cx - width * 0.5, y + 31, color, 3)
      this.line(this.cx + width * 0.5, y - 12, this.cx + width * 0.5, y + 31, color, 3)
    }
  }

  private noticeTop(b: Battle) {
    return this.narrow
      ? this.h * 0.248
      : this.touch
        ? this.h * 0.283
        : b.encounter.charging || b.encounter.linked || Number.isFinite(b.encounter.siegeTime)
          ? 154
          : 137
  }
  private messages(b: Battle) {
    let y = this.noticeTop(b)
    let i = 0
    for (const n of this.notices) {
      if (n.life <= 0) continue
      if (i++ > 0 && this.touch) break
      const hue = n.tone === 'reward' ? mint : n.tone === 'danger' ? '#ff8975' : bright
      this.c.globalAlpha = clamp(n.life * 2) * (i === 1 ? 1 : 0.83)
      const span = Math.min(n.width, this.w * (this.narrow ? 0.68 : 0.35))
      this.slant(this.edge, y - 13, span + 29, 25, '#020a18b8', 8)
      this.rect(this.edge, y - 10, 3, 19, hue)
      this.text(n.text, this.edge + 13, y, toast, hue, 'left', true, span)
      y += 28
    }
    this.c.globalAlpha = 1
    if (!this.touch && b.highAlert > 0) {
      this.text(
        'DEFEND ATLAS',
        this.w - this.edge,
        this.small ? 155 : b.level === 2 ? 211 : 188,
        md,
        red,
        'right',
        true,
      )
    }
  }
  private tips(b: Battle, input: PilotInput) {
    if (this.touch || !b.settings.hints) return
    const small = this.w < 1260
    const context =
      (b.flight.field?.index ?? 0) +
      Number(b.player.lock === 1) * 4 +
      Number(b.gunner.active) * 8 +
      Number(b.flight.bombs.hit.field) * 16
    if (this.clock - this.lastHelp > 0.25 || !this.help || context !== this.lastContext) {
      this.lastContext = context
      this.lastHelp = this.clock
      this.help = flightHint(b, input.guide === 'controller', input.steering)
    }
    if (this.narrow) return
    const y = this.h - (small ? 14 : 35)
    const width = this.w - (this.w > 1275 && this.h > 716 ? 912 : 746)
    if (width > 170) this.text(this.help, this.cx, y, small ? sm : tip, message, 'center', true, width)
  }
  private radio(audio: Mixer, b: Battle, yTarget?: number) {
    if (!b.settings.captions || !audio.caption || audio.seconds <= 0) return
    const c = this.c
    c.globalAlpha = clamp(audio.seconds * 5)
    if (audio.caption !== this.lastLine) {
      this.lastLine = audio.caption
      c.font = radio
      this.lineWidth = c.measureText(this.lastLine).width
    }
    const space =
      this.narrow || this.touch
        ? this.w - 56
        : Math.min(701, this.w - (this.w > 1275 && this.h > 716 ? 919 : 735))
    const allowed = yTarget ? this.w * 0.83 : Math.max(320, space)
    const width = Math.min(allowed, this.lineWidth + 46)
    const y =
      yTarget ??
      (this.touch
        ? this.h * (this.narrow ? 0.206 : 0.178)
        : this.narrow
          ? this.h - 205
          : this.h - (this.small ? 74 : 97))
    const radar = !yTarget && !this.touch && this.w > 1275 && this.h > 716
    const x = radar ? Math.max(this.cx, this.edge + 454 + width * 0.5) : this.cx
    const wrap = this.lineWidth + 29 > allowed && this.narrow
    this.slant(x - width * 0.5, y - 28, width, wrap ? 81 : 59, area, 12)
    const gun = audio.batteryCall ? b.fleet.warning : null
    const speaker = gun ? 'ATLAS   /   ' + gun.label + '   ·   ' + gun.timer.toFixed(1) + 's' : audio.speaker
    this.text(speaker, x, y - 12, sm, gun ? hot : cool, 'center', false, width - 23)
    if (wrap) {
      const pivot = this.lastLine.indexOf(' ', Math.floor(this.lastLine.length * 0.43))
      this.text(this.lastLine.slice(0, pivot), x, y + 10, radio, white, 'center', false, width - 19)
      this.text(this.lastLine.slice(pivot + 1), x, y + 32, radio, white, 'center', false, width - 19)
    } else this.text(this.lastLine, x, y + 11, radio, white, 'center', false, width - 22)
    c.globalAlpha = 1
  }
  private cutscene(b: Battle, audio: Mixer) {
    const jump = b.phase === 'warp',
      s = b.elapsed
    const h = this.h * (this.narrow ? 0.175 : 0.111)
    const x = this.edge
    this.rect(0, 0, this.w, h, '#02060df5')
    this.rect(0, this.h - h, this.w, h, '#02060df5')
    const title = jump
      ? s < 3.64
        ? 'JUMP DRIVE SPOOLING'
        : 'HARBINGER  /  SIGNAL LOST'
      : b.won
        ? 'TARGET DESTROYED'
        : 'CARRIER LOST'
    const color = jump ? cool : b.won ? hot : red
    this.text('0' + b.level + '   /   ' + missions[b.level].name.toUpperCase(), x, h * 0.306, sm, steel)
    this.text(title, x, h * 0.64, cine, color, 'left', false, this.w * 0.7)
    const status = jump ? clamp(s / 3.64) : clamp(s / 6.3)
    this.ticks(this.w - x - this.w * 0.15, h * 0.46, this.w * 0.15, 10, Math.ceil(24 * status), 24, color)
    if (audio.caption && b.settings.captions) this.radio(audio, b, this.h - h * 0.5)
    else
      this.text(
        jump ? 'REACQUIRING BLOCKADE CORVETTE' : 'FLIGHT RECORDER     /     ACS ATLAS',
        this.cx,
        this.h - h * 0.5,
        md,
        bright,
        'center',
      )
  }
}
