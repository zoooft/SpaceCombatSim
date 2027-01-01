import test from 'node:test'
import assert from 'node:assert/strict'
import { Battle } from '../src/game/battle'
import type { Capital, System } from '../src/game/capital'
import { visible } from '../src/game/aim'
import { STEP } from '../src/game/data'
import { LANCE_TIME } from '../src/game/encounter'

function disable(b:Battle,kind:System,cap:Capital=b.caps[1]){
  for(const p of cap.points)if(p.system===kind&&p.alive)b.damageCapital(cap,p,p.hp,b.player,'laser',p.p)
}

test('a live twin carrier can repair existing emitters only until the opposing launch bay goes dark',()=>{
  const b=new Battle(2)
  const [,a,c]=b.caps
  const e=b.encounter
  const s=c.find('shield')!
  b.damageCapital(c,s,233,b.player,'laser',s.p)
  const old=s.hp
  e.tick(12.01)
  assert.equal(s.hp,old+112)
  assert.equal(c.shield,c.maxShield-121)
  b.damageCapital(c,s,s.hp,b.player,'laser',s.p)
  e.tick(16.1)
  assert.equal(s.hp,0)
  assert.equal(c.shield,c.maxShield-s.maxHp)
  assert.ok(e.linked)
  disable(b,'shield',a)
  disable(b,'hangar',a)
  const last=c.find('shield')!
  b.damageCapital(c,last,211,b.player,'laser',last.p)
  assert.ok(!e.linked)
  e.tick(23)
  assert.equal(last.hp,last.maxHp-211)
  assert.equal(e.linkPulses,2)
  assert.ok(b.roster.delay(1)>b.roster.delay(0))
})

test('Citadel ion wave crosses once, strips no hull and permits a timed dodge or trench shelter',()=>{
  const g=new Battle(3,'interceptor')
  const c=g.caps[1],e=g.encounter,p=g.player
  disable(g,'shield')
  const pulse=()=>{
    e.pulseTime=.82
    e.tick(STEP)
    if(!e.sheltered)assert.ok(e.pulseETA<3.8)
    for(let i=0;i<202;i++)e.tick(STEP)
  }
  p.invuln=0
  p.p.copy(c.p);p.p.z+=525;p.p.y+=262
  p.shield=52
  pulse()
  assert.equal(p.shield,10)
  assert.equal(p.hp,p.maxHp)
  pulse()
  assert.equal(p.shield,0)
  assert.equal(p.hp,p.maxHp)
  p.shield=52
  p.evadeTime=.44
  pulse()
  assert.equal(p.shield,52)
  p.evadeTime=0
  p.p.copy(c.p);p.p.z-=319;p.p.y+=96
  pulse()
  assert.equal(p.shield,52)
  assert.ok(e.sheltered)
  disable(g,'defense')
  assert.ok(c.coreOpen)
  const points=g.record.points
  p.ammo=0
  e.tick(STEP)
  assert.ok(visible(p.p,c.find('core')!,g.caps))
  p.p.z+=210
  e.tick(STEP)
  assert.equal(g.record.points,points+1)
  assert.equal(p.ammo,p.spec.payload)
  assert.ok(e.trenchRun)
  e.tick(18)
  assert.equal(e.radius,0)
  assert.equal(g.record.points,points+1)
})

test('a rebuilt flagship charges a damaging lance until the bridge is destroyed',()=>{
  const b=new Battle(4)
  const c=b.caps[1],e=b.encounter
  assert.ok(c.maxShield>new Battle(1).caps[1].maxShield)
  assert.equal(e.charging,false)
  disable(b,'shield')
  assert.equal(e.charging,true)
  const a=b.atlas
  const old=a.shield
  e.tick(LANCE_TIME-.1)
  assert.equal(old,a.shield)
  assert.ok(c.find('bridge')!.charge>.96)
  e.tick(.11)
  assert.equal(e.lances,1)
  assert.ok(a.shield<old)
  const hull=a.hull
  disable(b,'bridge')
  assert.equal(c.broadside,Infinity)
  assert.equal(e.charging,false)
  e.tick(81)
  assert.equal(a.hull,hull)
  assert.equal(e.lances,1)
  b.tick()
  assert.ok(c.v.lengthSq()>0)
  disable(b,'engine')
  b.tick()
  assert.ok(c.points.every(p=>p.v.lengthSq()===0))
})

