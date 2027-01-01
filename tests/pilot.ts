import {Vector3} from 'three'
import type {Battle} from '../src/game/battle'
import {type ShipClass, clamp} from '../src/game/data'
import {visible} from '../src/game/aim'

/**
 * A test pilot limited to steering, throttle, buttons and launch. It does not
 * change the simulation clock, combatants, health, cooldowns, missions or save.
 * An obstructed hangar requires moving around the carrier to get line of sight.
 */
export class Pilot {
  private blocked=0
  private lastTarget=-1
  private flank=0
  private aim=new Vector3()
  private dir=new Vector3()
  constructor(readonly kind:ShipClass){}
  fly(b:Battle) {
    if(b.inHangar&&b.player.respawn<=0)b.launch(b.roster.available(this.kind,0)?this.kind:'bomber')
    if(!b.controlsEnabled)return
    const u=b.player,i=b.inputs
    const t=b.objective??b.pickObjective(u.p)
    if(!t)return
    if(t.id!==this.lastTarget){this.blocked=this.flank=0;this.lastTarget=t.id}
    const dist=u.p.distanceTo(t.p)
    if(!visible(u.p,t,b.caps)&&t.cap.shield<=0)this.blocked+=1/60
    else this.blocked=0
    if(this.blocked>1.5)this.flank=4
    else this.flank=Math.max(0,this.flank-1/60)
    const aim=this.aim.copy(t.p).addScaledVector(t.v,dist/u.spec.shot)
    if(this.flank>0){
      aim.copy(t.p).addScaledVector(t.v,1.8)
      aim.y+=369
      if(t.system==='hangar'||t.system==='engine'){
        const dz=t.system==='hangar'?-420:420
        aim.x+=t.cap.s*dz
        aim.z+=t.cap.c*dz
        aim.y-=219
      }
      if(aim.distanceTo(u.p)<104){this.flank=0;this.blocked=0}
    }
    const dir=this.dir.subVectors(aim,u.p).normalize()
    let yaw=dir.dot(u.right)
    const pitch=dir.dot(u.up)
    const dot=dir.dot(u.dir)
    if(dot<0&&Math.abs(yaw)+Math.abs(pitch)<.16)yaw=.44
    i.yaw=clamp(yaw*5,-1,1)
    i.pitch=clamp(pitch*5,-1,1)
    i.brake=dot<.4
    const speed=this.flank?1:dist>800?.95:dist>486?.65:dist<309?0:.3
    i.power=Math.abs(speed-u.throttle)<.015?0:Math.sign(speed-u.throttle)
    i.boost=dot>.9&&dist>1420
    i.fire=dot>.997&&dist<1800&&!this.flank
    if(i.fire&&u.target!==t&&b.tickCount%15===0)i.select='reticle'
    i.secondary=dot>.994&&!this.flank&&u.target===t&&u.lock>=1&&dist<1480
    i.evade=b.flight.incoming>0&&b.flight.eta<.68
    i.action=i.fire&&(u.kind==='bomber'?dist<689:u.kind==='gunship'?u.shield<218:dist<1120)
    i.pulse=u.kind==='gunship'&&i.fire&&u.ammo<4
  }
}
