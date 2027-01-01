import { loadout } from '../game/profile'
import type { Game } from './game'
import { Vector3 } from 'three'
import { lead } from '../game/aim'
import { classes, REBUILD, RESPAWN, SLOTS, type Side } from '../game/data'

/** Read-only, serializable observations. No global mutable simulation in normal play. */
export function instruments(g: Game) {
  const point = new Vector3()
  const route = new Vector3()
  // Target direction in the pilot's local axes. Browser tests can follow
  // the same intercept solution as the HUD without touching world state.
  const guidance = () => {
    const b = g.battle
    const p = b?.player,
      t = p?.target
    if (!b || !p || !t?.alive || !b.controlsEnabled) return null
    lead(p.p, t, p.spec.shot, point).sub(p.p).normalize()
    const approach = b.flight.approach
    if (approach.active) route.subVectors(approach.point, p.p).normalize()
    return {
      id: t.id,
      range: p.p.distanceTo(t.p),
      blocked: b.flight.obscured,
      flank: approach.active
        ? {
            right: route.dot(p.right),
            up: route.dot(p.up),
            forward: route.dot(p.dir),
            range: p.p.distanceTo(approach.point),
          }
        : null,
      right: point.dot(p.right),
      up: point.dot(p.up),
      forward: point.dot(p.dir),
      onscreen: g.hud.sight.targetVisible,
      inGunRange: g.hud.sight.inGunRange,
      pip: g.hud.sight.guideX < 0 ? null : [g.hud.sight.guideX, g.hud.sight.guideY],
    }
  }
  const snapshot = () => {
    const b = g.battle
    function formation(side: Side) {
      const r = b!.roster
      return {
        active: r.slots(side, false),
        slots: r.slots(side),
        limit: SLOTS,
        counts: Object.fromEntries(classes.map((c) => [c, r.count(side, c)])),
        gunshipWait: r.rebuild[side],
        attackers: r.teams[side].filter((u) => u.alive && u.target === b!.player).length,
        bayDelay: r.delay(side),
      }
    }
    const p = b?.player
    const t = p?.target
    return {
      page: g.page,
      ready: g.ready,
      busy: g.loading,
      paused: g.paused,
      level: g.level,
      ship: g.kind,
      steering: g.input.steering ? 'stick' : 'relative',
      pointerLocked: g.input.locked,
      dev: g.profile.dev,
      save: structuredClone(g.profile.progress),
      loadout: loadout(g.profile.progress),
      persistent: g.profile.persistent,
      audio: g.audio.info,
      device: g.device.info(),
      rebuild: REBUILD,
      respawn: RESPAWN,
      battle:
        b && p
          ? {
              phase: b.phase,
              live: b.live,
              time: b.time,
              elapsed: b.elapsed,
              tick: b.tickCount,
              won: b.won,
              objective: b.primary,
              detail: b.detail,
              team: [formation(0), formation(1)],
              projectiles: b.ordnance.active.length,
              wave: b.wave,
              record: { ...b.record },
              telemetry: {
                incoming: Array.from(b.recorder.hits),
                systems: Array.from(b.recorder.siege),
                lostTo: b.recorder.finisher,
                shieldBreaks: b.recorder.breaks,
                seals: b.recorder.seals,
                shaken: b.recorder.shaken,
                reflected: b.recorder.reflected,
              },
              pilots: b.units.filter((u) => u.alive).length,
              support: p.alive && p.kind === 'gunship' ? { ...b.combat.support() } : null,
              order: b.ai.order,
              bonus: b.bonus,
              decorated: b.decorated,
              interceptions: b.combat.interceptions,
              wing: b.units
                .filter((u) => u.alive && b.ai.commanded(u))
                .map((u) => ({ id: u.id, kind: u.kind, target: u.target?.id ?? null })),
              cover: {
                charge: b.cover.charge,
                relays: b.cover.relays,
                awaitingWing: b.cover.awaitingWing,
                nextWave: b.cover.nextWave,
                salvos: b.cover.volleys,
                cooldown: b.cover.cooldown,
                power: b.cover.source,
                talon: b.cover.strength,
                rallies: b.cover.rallies,
                deployed: b.cover.deployed,
                downed: b.cover.downed,
                losses: b.cover.losses,
              },
              encounter: {
                siegeTime: b.encounter.siegeTime,
                linked: b.encounter.linked,
                transfers: b.encounter.linkPulses,
                ionRadius: b.encounter.radius,
                pulseETA: b.encounter.pulseETA,
                inTrench: b.encounter.sheltered,
                trenchRun: b.encounter.trenchRun,
                charging: b.encounter.charging,
                lance: b.encounter.lanceTime,
                fired: b.encounter.lances,
              },
              player: {
                kind: p.kind,
                alive: p.alive,
                hp: p.hp,
                shield: p.shield,
                position: p.p.toArray(),
                direction: p.dir.toArray(),
                guidance: guidance(),
                throttle: p.throttle,
                special: p.specialCd,
                missileETA: b.flight.eta,
                collisionETA: b.flight.terrainETA,
                cruise: p.cruise,
                brace: p.brace,
                maxHp: p.maxHp,
                maxShield: p.maxShield,
                targetElite: t?.type === 'craft' && t.elite,
                speed: p.v.length(),
                boost: p.boost,
                heat: p.heat,
                ammo: p.ammo,
                evade: p.evadeCd,
                field: p.fieldCd,
                pulse: p.pulseCd,
                lock: p.lock,
                target: t?.type === 'system' ? t.system : t?.kind || null,
                respawn: p.respawn,
                incoming: b.flight.incoming,
                nose: g.view?.chase.nose,
              },
              capitals: b.caps.map((c) => ({
                name: c.kind,
                active: c.active,
                visible: c.visible,
                shield: c.shield,
                hull: c.hull,
                maxHull: c.maxHull,
                maxShield: c.maxShield,
                coreOpen: c.coreOpen,
                jumped: c.jumped,
                warded: c.warded,
                systems: c.points.map((q) => ({
                  kind: q.system,
                  hp: q.hp,
                  maxHp: q.maxHp,
                  seals: q.seals,
                  protected: q.protectedHP,
                  breached: q.breachFlash > 0,
                  required: q.required,
                  vulnerable: q.vulnerable,
                })),
              })),
            }
          : null,
    }
  }
  return Object.freeze({
    snapshot,
    metrics: () => g.device.log.report(),
    resetMetrics: () => g.device.log.reset(),
    check: () => {
      g.battle?.roster.check()
      const gl = g.device.renderer.getContext()
      return { webglError: gl.getError(), contextLost: gl.isContextLost(), slotsValid: true }
    },
  })
}
