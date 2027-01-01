import type { Game } from './game'
import { classes, REBUILD, RESPAWN, SLOTS, type Side } from '../game/data'

/** Read-only, serializable observations. No global mutable simulation in normal play. */
export function instruments(g:Game) {
  const snapshot=()=>{
    const b=g.battle
    function formation(side:Side){
      const r=b!.roster
      return {
        active:r.slots(side,false),slots:r.slots(side),limit:SLOTS,
        counts:Object.fromEntries(classes.map(c=>[c,r.count(side,c)])),
        gunshipWait:r.rebuild[side],
        attackers:r.teams[side].filter(u=>u.alive&&u.target===b!.player).length,
        bayDelay:r.delay(side),
      }
    }
    const p=b?.player
    const t=p?.target
    return {
      page:g.page,ready:g.ready,busy:g.loading,paused:g.paused,level:g.level,ship:g.kind,
      dev:g.profile.dev,save:structuredClone(g.profile.progress),persistent:g.profile.persistent,
      audio:g.audio.info,device:g.device.info(),rebuild:REBUILD,respawn:RESPAWN,
      battle:b&&p?{
        phase:b.phase,live:b.live,time:b.time,elapsed:b.elapsed,tick:b.tickCount,won:b.won,objective:b.primary,detail:b.detail,
        team:[formation(0),formation(1)],projectiles:b.ordnance.active.length,wave:b.wave,record:{...b.record},
        pilots:b.units.filter(u=>u.alive).length,
        order:b.ai.order,bonus:b.bonus,decorated:b.decorated,interceptions:b.combat.interceptions,
        wing:b.units.filter(u=>u.alive&&b.ai.commanded(u)).map(u=>({id:u.id,kind:u.kind,target:u.target?.id??null})),
        encounter:{linked:b.encounter.linked,transfers:b.encounter.linkPulses,ionRadius:b.encounter.radius,
          inTrench:b.encounter.sheltered,trenchRun:b.encounter.trenchRun,
          charging:b.encounter.charging,lance:b.encounter.lanceTime,fired:b.encounter.lances},
        player:{kind:p.kind,alive:p.alive,hp:p.hp,shield:p.shield,position:p.p.toArray(),direction:p.dir.toArray(),
          speed:p.v.length(),boost:p.boost,heat:p.heat,ammo:p.ammo,evade:p.evadeCd,field:p.fieldCd,pulse:p.pulseCd,
          lock:p.lock,target:t?.type==='system'?t.system:t?.kind||null,respawn:p.respawn,
          incoming:b.flight.incoming,nose:g.view?.chase.nose},
        capitals:b.caps.map(c=>({name:c.kind,active:c.active,visible:c.visible,shield:c.shield,hull:c.hull,
          coreOpen:c.coreOpen,jumped:c.jumped,warded:c.warded,
          systems:c.points.map(q=>({kind:q.system,hp:q.hp,required:q.required,vulnerable:q.vulnerable}))})),
      }:null
    }
  }
  return Object.freeze({
    snapshot,
    metrics:()=>g.device.log.report(),
    resetMetrics:()=>g.device.log.reset(),
    check:()=>{
      g.battle?.roster.check()
      const gl=g.device.renderer.getContext()
      return {webglError:gl.getError(),contextLost:gl.isContextLost(),slotsValid:true}
    },
  })
}
