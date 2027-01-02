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
    const f = b.flight,
      eye = f.sightOrigin
    lead(eye, t, p.spec.shot, point).sub(eye).normalize()
    const approach = b.flight.approach
    if (approach.active) route.subVectors(approach.point, p.p).normalize()
    return {
      id: t.id,
      range: eye.distanceTo(t.p),
      type: t.type,
      sealed: t.type === 'system' && t.sealed,
      fieldRange: f.fieldRange,
      external: t.type === 'system' && t.cap.shield > 0 && !t.cap.inside(eye),
      mount: t.type === 'system' ? t.label : null,
      carrier: t.type === 'system' ? t.cap.index : null,
      required: t.type === 'system' && t.required,
      blocked: b.flight.obscured,
      flank: approach.active
        ? {
            exiting: approach.exiting,
            right: route.dot(p.right),
            up: route.dot(p.up),
            forward: route.dot(p.dir),
            range: p.p.distanceTo(approach.point),
          }
        : null,
      right: point.dot(f.sightRight),
      up: point.dot(f.sightUp),
      forward: point.dot(f.sightDir),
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
        bays: r.bays[side].filter((q) => q.alive).length,
        launches: r.launches[side],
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
              objectiveId: b.objective?.id ?? null,
              detail: b.detail,
              finishField: b.finishField,
              team: [formation(0), formation(1)],
              projectiles: b.ordnance.active.length,
              wave: b.wave,
              record: { ...b.record },
              telemetry: {
                incoming: Array.from(b.recorder.hits),
                systems: Array.from(b.recorder.siege),
                weapons: Array.from(b.recorder.weapons),
                releases: b.recorder.releases,
                guided: b.recorder.guided,
                energy: Array.from(b.recorder.energy),
                plating: Array.from(b.recorder.plating),
                outflown: b.recorder.outflown,
                lostTo: b.recorder.finisher,
                shieldBreaks: b.recorder.breaks,
                seals: b.recorder.seals,
                shaken: b.recorder.shaken,
                reflected: b.recorder.reflected,
              },
              fleet: {
                fired: [...b.fleet.shots],
                warning: b.fleet.warning?.id ?? null,
                lastBeam: b.fleet.lastBeam,
                origin: b.fleet.lastGun?.id ?? null,
                victim: b.fleet.lastVictim?.index ?? null,
                field: b.fleet.lastField,
                damage: b.fleet.lastPower,
                lastWing: b.siegeAtRisk,
                withdrew: b.withdrawn,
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
                talon: b.cover.airborne,
                queued: b.cover.strength - b.cover.airborne,
                rallies: b.cover.rallies,
                deployed: b.cover.deployed,
                downed: b.cover.downed,
                losses: b.cover.losses,
                running: b.cover.coverRun,
                marked: b.cover.request?.id ?? null,
                escort: b.cover.escort?.id ?? null,
                pursuer: b.cover.pursuer?.id ?? null,
                dominance: b.cover.dominance,
                reinforcements: b.roster.hasBay(1),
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
                targetAce: t?.type === 'craft' && t.ace,
                nearAttackers: b.roster.teams[1].filter((u) => b.flight.closeAttack(u)).map((u) => u.id),
                aces: b.roster.teams[1]
                  .filter((u) => u.alive && u.ace)
                  .map((u) => ({ id: u.id, elite: u.elite, distance: p.p.distanceTo(u.p) })),
                flak: b.ai.flakOnPilot,
                inside: b.flight.field?.index ?? null,
                crossing: b.flight.crossing,
                forwardSpeed: p.v.dot(p.dir),
                speed: p.v.length(),
                boost: p.boost,
                heat: p.heat,
                ammo: p.ammo,
                secondaryCd: p.secondaryCd,
                evade: p.evadeCd,
                field: p.fieldCd,
                pulse: p.pulseCd,
                lock: p.lock,
                target: t?.type === 'system' ? t.system : t?.kind || null,
                respawn: p.respawn,
                incoming: b.flight.incoming,
                missileSource: b.flight.attacker?.id ?? null,
                hostileLock: b.flight.warning,
                nose: g.view?.chase.nose,
              },
              bombs:
                p.alive && p.kind === 'bomber' && b.flight.bombs.count
                  ? {
                      locked: b.flight.bombs.target?.id ?? null,
                      impact: b.flight.bombs.hit.part?.id ?? null,
                      field: b.flight.bombs.hit.field,
                      hits: b.flight.bombs.hit.cap?.index ?? null,
                      eta: b.flight.bombs.time,
                      end: b.flight.bombs.points[b.flight.bombs.count - 1].toArray(),
                    }
                  : null,
              gunner:
                p.kind === 'gunship'
                  ? {
                      seat: b.gunner.seat,
                      active: b.gunner.active,
                      zoom: b.gunner.zoom,
                      helm: b.gunner.course,
                      mark: b.gunner.mark?.id ?? null,
                      destination: b.gunner.destination.toArray(),
                      order: b.gunner.maneuver,
                      range: b.gunner.distance,
                      orbit: b.gunner.orbit,
                      fired: b.gunner.fired,
                      commands: b.gunner.commanded,
                      sight: b.gunner.forward.toArray(),
                      camera: b.gunner.eye.toArray(),
                    }
                  : null,
              capitals: b.caps.map((c) => ({
                name: c.kind,
                callsign: c.name,
                position: c.p.toArray(),
                velocity: c.v.toArray(),
                yaw: c.yaw,
                thrust: c.thrust,
                drives: c.live('engine'),
                batteries: c.live('battery'),
                chargeTime: c.broadside,
                battery: c.nextBattery?.id ?? null,
                gunnery: {
                  fired: c.gunnery.fired,
                  gun: c.gunnery.gun?.id ?? null,
                  stopped: c.gunnery.stopped,
                  canceled: c.gunnery.canceled?.id ?? null,
                  received: c.gunnery.received,
                  from: c.gunnery.from?.id ?? null,
                  field: c.gunnery.field,
                  mount: c.gunnery.mount?.id ?? null,
                  damage: c.gunnery.damage,
                },
                generators: c.live('shield'),
                recharge: c.recharge,
                capacity: c.capacity,
                active: c.active,
                visible: c.visible,
                shield: c.shield,
                hull: c.hull,
                maxHull: c.maxHull,
                maxShield: c.maxShield,
                coreOpen: c.coreOpen,
                jumped: c.jumped,
                holding: c.holding,
                systems: c.points.map((q) => ({
                  kind: q.system,
                  id: q.id,
                  label: q.label,
                  position: q.p.toArray(),
                  bank: q.bank,
                  ventral: q.ventral,
                  tracking: q.trackingPilot > 0 && q.trackingGen === p.gen,
                  charge: q.charge,
                  cooldown: q.timer,
                  bearing: q.bearing,
                  hacked: q.hacked,
                  wrecked: q.destroyedAt >= 0,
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
