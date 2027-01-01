import type { ShipClass, Side } from '../game/data'
import { Foundry, type Point, lit } from './foundry'

/**
 * Projected far-field meshes for fill- and transform-limited adapters.
 * At a radius of a few pixels these retain the opening between enemy prongs,
 * the swept allied wings, a raised canopy and the various nacelle layouts.
 * Exhaust and weapons still use the original airframe's sockets.
 */
export function outline(kind:ShipClass,side:Side) {
  const f=new Foundry(9,true)
  const heavy=kind==='gunship',bomb=kind==='bomber',swift=kind==='interceptor'
  const w=heavy?14.7:bomb?9.8:swift?7.9:8.6
  const z=heavy?12.4:bomb?8:swift?6.92:7.99
  const h=heavy?3:bomb?1.78:1.05
  const x=w*(heavy?.34:bomb?.29:.185)
  const hull=side?0x8f2330:0xe8e8df
  const dark=side?0x453044:0x586475
  const glass=side?0xff4938:0x263a4f
  const signal=side?lit(0xff2537):0xff5823

  // Two longitudinal ridges give each fuselage and engine pod its volume.
  function pod(cx:number,width:number,height:number,front:number,back:number,roof:number) {
    const nose:Point=[cx,0,front],rear:Point=[cx,0,back]
    const shoulder=front+(back-front)*.61
    const a:Point=[cx-width,0,shoulder],b:Point=[cx+width,0,shoulder]
    const top:Point=[cx,height,shoulder-.7],belly:Point=[cx,-height*.75,shoulder]
    f.face([nose,a,top],roof);f.face([nose,top,b],roof)
    f.face([a,top,rear],hull);f.face([b,rear,top],hull)
    f.face([a,belly,nose],dark,[0,-1,0]);f.face([b,nose,belly],dark,[0,-1,0])
    f.face([a,rear,belly],dark,[0,-1,0]);f.face([b,belly,rear],dark,[0,-1,0])
  }
  pod(0,x,h*1.6,-z,z*.98,hull)
  pod(0,x*.51,h*2.21,-z*.64,z*.24,glass)
  f.mirror(()=>{
    if(side){
      const tip=swift?-z:bomb?-.27*z:-.77*z
      f.plate([[.03*w,-z*.4],[.75*w,-z*.18],[.61*w,.62*z],[.04*w,.51*z]],0,h*.76,hull,dark)
      f.plate([[w,tip],[.94*w,.26*z],[.52*w,.68*z],[.54*w,.03*z]],0,h*1.19,dark,hull)
      f.face([[w,h*.64,tip],[.93*w,h*.65,.18*z],[.74*w,h*.66,.33*z]],signal)
      pod(.52*w,.17*w,h*1.97,-z*.37,z*.53,hull)
    }else{
      const tail=(swift?.88:heavy?.64:.48)*z
      f.plate([[.08*w,-.45*z],[w,tail-h*.61],[w,tail+h*.61],[.08*w,.61*z]],0,.52*h,hull,dark)
      f.face([[.54*w,h*.28,-.1*z],[.77*w,h*.28,.5*tail],[.85*w,h*.28,tail],[.62*w,h*.28,tail]],signal)
      pod(.319*w,.17*w,h*1.22,-z*.54,z*.94,dark)
      const k=w*(heavy||bomb?.82:.34)
      f.face([[k,0,z*.12],[k,h*2.28,z*.64],[k,0,z*.62]],hull,[1,0,0])
      f.face([[k,0,z*.12],[k,h*2.28,z*.64],[k,0,z*.62]],hull,[-1,0,0])
    }
    if(heavy||bomb)pod(.55*w,.17*w,h*1.41,-.84*z,.91*z,side?hull:0xb7bfcc)
  })
  return f.compile()
}
