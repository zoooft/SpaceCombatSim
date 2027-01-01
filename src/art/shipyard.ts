import { type BufferGeometry } from 'three'
import { Foundry, glass, lit, metal, trim, windowLight, type Outline } from './foundry'
import { Capital, type Section, type System } from '../game/capital'
import { random, type Side } from '../game/data'

const dark=metal(0x171e2a), pit=trim(0x070b13), rim=metal(0x697386), bone=0xafb8c2
const safety=0xff7b24, lamp=lit(0xffb97b), aqua=lit(0x42ebff), red=lit(0xff3443)
const base=0x384557
const chrome=0x758599
const sunlit=0xd9e3ec

/** Flight structures are built around the same sections used for collision.
 * The two longitudinal halves separate during the terminal hull breach. */
function forge(cap:Capital,low=false) {
  const ally=cap.team===0,station=cap.station
  const main=ally?0xc4cbd2:station?0x747b9e:0x888b95
  const shell=ally?0x7a879e:station?0x484f69:0x4c5362
  const lower=ally?0x47546a:station?0x2c344f:0x303442
  const livery=ally?0xeb5d19:station?0x772641:0x9b202b
  const emissive=ally?aqua:red
  const windows=windowLight(ally?0x91ddff:station?0xffd4c4:0xffc995)
  const rng=random(11+cap.sections.length*47)
  const halves=[new Foundry(78),new Foundry(78)]
  let f=halves[0]

  /** Service spine with staggered plating, recessed floor and trace lighting. */
  function channel(x:number,y:number,z:number,w:number,length:number){
    const left=x-w*.5,right=x+w*.5
    f.deck(x,y,z,w,2.7,length,dark,lower,0)
    f.deck(left+1.6,y+1,z,2.7,3,length,rim,base,0)
    f.deck(right-1.6,y+1,z,2.7,3,length,rim,base,0)
    const steps=Math.max(2,Math.ceil(length/57))
    for(let i=0;i<steps;i++){
      const a=z-length*.5+(i+.5)*length/steps
      f.deck(x,y+2,a,w*.62,4.2,length/steps*.76,i%2?shell:lower,dark,0)
      f.deck(x,y+4.34,a,w*.38,.98,length/steps*.16,windows,dark,0)
    }
  }
  function stripes(x:number,y:number,z:number,extent:number,w:number){
    f.plate([[x-w*.5,z-extent*.5],[x+w*.26,z-extent*.5],[x+w*.46,z+extent*.44],[x-w*.33,z+extent*.44]],y,1.05,livery,livery)
    f.plate([[x+w*.365,z-extent*.5],[x+w*.48,z-extent*.5],[x+w*.69,z+extent*.44],[x+w*.56,z+extent*.44]],y,1.1,livery,livery)
  }

  function flank(half:number,y:number,z:number,h:number,d:number,sign:number) {
    const x=half*sign
    const bands=Math.max(1,Math.ceil(h/40))
    const rows=Math.max(1,Math.floor(d/79))
    for(let j=0;j<bands;j++){
      const b=y+h*((j+.5)/bands-.5)
      f.deck(x+sign*1.1,b,z,4,h/bands*.66,d*.93,lower,dark,0)
      for(let i=0;i<rows;i++){
        const section=d/rows
        const a=z+(i-(rows-1)*.5)*section
        const width=section*(.52+rng()*.34)
        const height=h/bands*(.35+rng()*.23)
        const xp=x+sign*(3.8+rng()*2.1)
        f.deck(xp,b,a,6.9,height,width,rng()>.7?chrome:shell,shell,0)
        const ya=b-height*.13
        if(rng()<.79) {
          const xf=xp+sign*3.55
          f.face([[xf,ya,a-width*.41],[xf,ya+2.4,a-width*.41],[xf,ya+2.4,a+width*.41],[xf,ya,a+width*.41]],windows,[sign,0,0])
          f.face([[xf,ya-3.4,a-width*.26],[xf,ya-1.9,a-width*.26],[xf,ya-1.9,a+width*.41],[xf,ya-3.4,a+width*.41]],windows,[sign,0,0])
        }
      }
    }
  }

  function segment(b:Section,w:number,h:number,d:number) {
    const a=w*.5,top=h*.5,z=d*.5
    switch(b.kind) {
      case 'ring': {
        // Citadel: deep layered facets and a continuous lightway visible
        // between the two bands, with an inset strip along the outside.
        f.loft([[-z,0,0,w*.93,h*.92],[z,0,0,w*1.08,h]],shell,lower,dark,.23,main)
        f.loft([[-z,0,-2,w*.99,h*.56],[z+.74,0,-2,w*1.09,h*.56]],lower,base,dark,.17)
        f.loft([[-z,0,0,w,h*.15],[z+2,0,0,w*1.10,h*.15]],pit,pit,pit,.11)
        f.face([[-a*.98,-2,z+2.22],[a*.98,-2,z+2.22],[a*.98,2,z+2.22],[-a*.98,2,z+2.22]],windows,[0,0,1])
        f.deck(0,top-1,0,w*.58,10,d*.88,main,lower,.19)
        f.deck(0,top+4,0,w*.34,4.3,d*.72,lower,dark,0)
        f.deck(0,top+6.63,0,w*.21,1,d*.53,windows,pit,0)
        if(rng()<.4)stripes(-w*.19,top+4.71,0,d*.78,w*.077)
        break
      }
      case 'tower':
        f.loft([[-z,0,0,w*.62,h*.76],[-z*.46,0,0,w*.97,h],[z*.73,0,0,w,h],[z,0,0,w*.73,h*.83]],main,shell,lower,.32)
        for(let i=0;i<4;i++) {
          const y=h*(-.31+i*.18)
          f.deck(0,y,0,w*(1.03-i*.04),h*.11,d*(.96-i*.063),i===2?livery:main,lower,.17)
          f.deck(0,y+h*.061,0,w*(1.04-i*.04),2.3,d*(.94-i*.061),windows,windows,.16)
        }
        f.deck(0,top,0,w*.69,7,d*.62,main,shell,.21)
        for(let s=-1;s<=1;s+=2){
          const x=s*a*.57
          f.lathe(x,z*.21,[[top-4,5],[top+9,3.4],[top+24,1.5],[top+45,.4]],[dark,rim,rim,emissive],6,true)
          f.lathe(x,z*.21,[[top+42,.88],[top+46,.68]],emissive,5,true)
        }
        break
      case 'bow':
        f.loft([[-z,0,-top*.13,w*.49,h*.62],[-z*.03,0,0,w*.89,h*.92],[z,0,0,w,h]],main,shell,lower,.26)
        f.loft([[-z*1.04,0,-top*.16,w*.46,h*.34],[0,0,0,w*.92,h*.27],[z,0,0,w*1.07,h*.33]],livery,dark,lower,.11)
        for(const s of [-1,1]){
          f.lathe(s*w*.11,-top*.16,[[-z-22,3],[-z-4,5],[z*.12,7]],[rim,dark],7)
          f.lathe(s*w*.11,-top*.16,[[-z-24,3],[-z-22,3.4]],emissive,7)
        }
        break
      case 'motor':
        f.loft([[-z,0,0,w*.89,h*.9],[0,0,0,w,h],[z,0,0,w*.91,h*.97]],shell,lower,dark,.37)
        for(let i=0;i<4;i++){
          const k=z*(-.66+i*.39)
          f.loft([[k,0,0,w*1.03,h*1.01],[k+8,0,0,w*1.04,h*1.02]],i===0?livery:main,lower,dark,.39)
        }
        break
      case 'deck':
        f.deck(0,0,0,w,h,d,main,shell,.10)
        f.plate([[-a*.85,-z*.92],[-a*.22,-z*.93],[-a*.42,z*.86],[-a*.81,z*.93]],top+.86,2.3,shell,lower,.014)
        channel(a*.36,top+.74,0,w*.21,d*.83)
        if(d>152)stripes(-a*.56,top+2.67,-d*.1,d*.60,w*.11)
        break
      case 'wall':
        f.loft([[-z,0,0,w*.7,h*.88],[-z*.89,0,0,w,h],[z*.89,0,0,w,h],[z,0,0,w*.7,h*.88]],shell,lower,dark,.19,main)
        f.mirror(()=>{
          flank(a,6,0,h*.62,d*.84,1)
          for(let i=0;i<16;i++){
            const z1=-z*.84+i*d*.056
            f.deck(a-1,17,z1,14,h*.68,11,rim,base,0)
            f.deck(a+7.9,30,z1,2.9,28,3.6,i%3?windows:emissive,dark,0)
          }
        })
        channel(0,top,0,w*.44,d*.88)
        break
      case 'arm': {
        const strut:Outline=[[-a,-z*.62],[-a*.7,-z],[a*.7,-z],[a,-z*.67],[a,z*.67],[a*.74,z],[-a*.74,z],[-a,z*.74]]
        f.plate(strut,0,h*.96,main,lower,.14)
        f.deck(0,0,0,w*1.01,h*.28,d*1.05,livery,dark,.18)
        for(let i=-2;i<=2;i++){
          f.deck(i*w*.15,top-6,0,w*.071,22,d*.73,shell,lower,.03)
          f.deck(i*w*.15,top+6,0,w*.044,4,d*.33,windows,dark,0)
        }
        break
      }
      default:{
        const keel=b.kind==='keel'
        const narrow=keel?.84:.56
        f.loft([[-z,0,0,w*narrow,h*.78],[-z*.76,0,0,w*.92,h*.99],[z*.25,0,0,w,h],[z,0,0,w*.82,h*.86]],main,shell,lower,.31)
        f.loft([[-z,0,-1,w*narrow,h*.36],[-z*.61,0,-1,w,h*.46],[z*.6,0,-1,w*1.03,h*.46],[z,0,-1,w*.87,h*.43]],lower,dark,lower,.16)
        // A central service trench with alternating panels and raised ribs.
        const steps=Math.max(3,Math.floor(d/82))
        const length=d*.79/steps
        for(let i=0;i<steps;i++) {
          const front=-z*.81+i*length
          const x=(i%2===0?1:-1)*w*.039
          const y=top-6.8+rng()*3
          const paint=i===1||i===steps-2&&steps>5?livery:rng()<.47?main:shell
          f.loft([[front,x,y,w*.77,14],[front+length*.16,x,y+2.8,w*.8,19],[front+length*.94,x,y,w*.78,17]],paint,lower,dark,.24)
          f.deck(x,y+13,front+length*.36,w*.26,4.1,length*.31,shell,lower,0)
          if(i%3===1)f.deck(x,y+15.8,front+length*.38,w*.16,1.7,length*.12,windows,windows,0)
        }
        for(const s of [-1,1])flank(a,-1,0,h*.56,d*.79,s)
        if(!keel){
          f.fin([[-top*.13,-z*.71],[top*.83,-z*.66],[top*.63,z*.82],[-top*.36,z*.68]],a*.95,6,main,shell)
          if(!ally){
            f.plate([[-a*.46,-z*1.05],[a*.27,-z*1.02],[a*.59,-z*.18],[-a*.66,-z*.47]],-top*.65,h*.65,livery,lower,.09)
          }
        }
        break
      }
    }
  }
  function coarse(b:Section,w:number,h:number,d:number) {
    const a=w*.5,top=h*.5,z=d*.5
    switch(b.kind){
      case 'ring':
        f.loft([[-z,0,0,w*.93,h*.92],[z,0,0,w*1.08,h]],shell,lower,dark,.23,main)
        f.face([[-a*.98,-2,z+1],[a*.98,-2,z+1],[a*.98,2,z+1],[-a*.98,2,z+1]],windows,[0,0,1])
        f.deck(0,top,0,w*.59,10,d*.82,main,lower,0)
        f.deck(0,top+5.9,0,w*.21,1,d*.53,windows,pit,0)
        break
      case 'tower':
        f.loft([[-z,0,0,w*.62,h*.76],[-z*.46,0,0,w*.97,h],[z*.73,0,0,w,h],[z,0,0,w*.73,h*.83]],main,shell,lower,.32)
        for(let i=0;i<3;i++)f.deck(0,h*(-.2+i*.21),0,w*(1.03-i*.054),h*.1,d*(.96-i*.06),main,i===1?livery:windows,0)
        f.mirror(()=>f.pipe([a*.57,top-3,z*.21],[a*.57,top+43,z*.21],2.31,rim,4))
        break
      case 'bow':
        f.loft([[-z,0,-top*.13,w*.49,h*.62],[-z*.03,0,0,w*.89,h*.92],[z,0,0,w,h]],main,shell,lower,.26)
        f.loft([[-z*1.04,0,-top*.16,w*.46,h*.34],[z,0,0,w*1.07,h*.33]],livery,dark,lower,.11)
        f.mirror(()=>f.pipe([w*.11,-top*.16,-z-22],[w*.11,-top*.16,-z],4,rim,4))
        break
      case 'motor':
        f.loft([[-z,0,0,w*.89,h*.9],[0,0,0,w,h],[z,0,0,w*.91,h*.97]],shell,lower,dark,.37)
        for(let i=0;i<3;i++)f.deck(0,h*.47,z*(-.63+i*.55),w*.75,12,12,i?main:livery,lower,0)
        break
      case 'deck':
        f.deck(0,0,0,w,h,d,main,shell,.10)
        f.deck(a*.36,top,0,w*.21,4,d*.83,lower,dark,0)
        f.deck(a*.36,top+2.2,0,w*.049,1,d*.66,windows,pit,0)
        break
      case 'wall':
        f.loft([[-z,0,0,w*.7,h*.88],[-z*.89,0,0,w,h],[z*.89,0,0,w,h],[z,0,0,w*.7,h*.88]],shell,lower,dark,.19,main)
        f.mirror(()=>{
          f.deck(a,10,0,12,h*.4,d*.8,dark,base,0)
          for(let i=0;i<8;i++){
            const z1=-z*.84+i*d*.115
            f.deck(a+1,17,z1,14,h*.68,11,rim,i%2?windows:emissive,0)
          }
        })
        f.deck(0,top,0,w*.39,6,d*.87,rim,dark,0)
        break
      case 'arm':
        f.loft([[-z,0,0,w*.75,h],[-z*.6,0,0,w,h],[z*.74,0,0,w,h],[z,0,0,w*.75,h]],main,lower,dark,.18)
        f.deck(0,0,0,w*1.012,h*.18,d*.86,livery,livery,0)
        for(let i=-1;i<=1;i++)f.deck(i*w*.27,top-6,0,w*.08,22,d*.72,shell,lower,0)
        break
      default:{
        const narrow=b.kind==='keel'?.84:.56
        f.loft([[-z,0,0,w*narrow,h*.78],[-z*.76,0,0,w*.92,h*.99],[z*.25,0,0,w,h],[z,0,0,w*.82,h*.86]],main,shell,lower,.31)
        f.loft([[-z,0,-1,w*narrow,h*.36],[-z*.61,0,-1,w,h*.46],[z*.6,0,-1,w*1.03,h*.46],[z,0,-1,w*.87,h*.43]],lower,dark,lower,.16)
        f.deck(0,top-2,0,w*.53,16,d*.64,shell,lower,0)
        f.deck(.04*w,top+6,-d*.08,w*.23,3,d*.21,livery,dark,0)
        f.mirror(()=>{
          const steps=Math.max(2,Math.ceil(d*.006))
          for(let i=0;i<steps;i++){
            const a0=(i/steps-.42)*d*.71,z0=a0+d/steps*.62
            const xp=a*1.016+3
            f.face([[xp,.22,a0],[xp,.22,z0],[xp,5.4,z0],[xp,5.4,a0]],windows,[1,0,0])
          }
        })
      }
    }
  }
  for(const b of cap.sections){
    const w=b.half.x*2,h=b.half.y*2,d=b.half.z*2
    f=halves[b.center.x>0||b.center.x===0&&b.center.z>0?1:0]
    f.place(b.center.toArray(),[0,b.angle,0],()=>low?coarse(b,w,h,d):segment(b,w,h,d))
  }
  if(!station&&!low){
    const n=cap.kind==='dreadnought'?12:cap.kind==='corvette'?5:9
    // Recessed maintenance piers below the long keel.
    for(let i=0;i<n;i++){
      const z=(i/(n-1)-.5)*cap.shieldSize.z*1.12
      f=halves[z<0?0:1]
      f.deck(0,-cap.sections[0].half.y,z,cap.sections[0].half.x*1.55,39,42,shell,lower,.11)
      f.deck(0,-cap.sections[0].half.y-22,z,cap.sections[0].half.x*.6,8,31,lower,dark,0)
    }
  }
  if(ally) {
    f=halves[0]
    // Directional guidance lights and a wrap-around catapult aperture.
    for(const s of [-1,1]) {
      f.deck(s*62,87,-374,9,107,15,base,dark)
      f.deck(s*59,87,-383,5,86,5,aqua,aqua,0)
      f.deck(s*44,39,-295,3.1,3,217,aqua,aqua,0)
      for(let j=0;j<7;j++){
        f.deck(s*54,117,-360+j*31,4,6,17,windows,windows,0)
        f.deck(s*47,46,-360+j*31,9,9,7,base,dark,0)
      }
    }
    f.deck(0,137,-373,139,13,25,shell,lower)
    f.deck(0,132,-387,124,4,6,aqua,aqua)
    for(let i=-2;i<=2;i++)f.deck(i*21,157,-378,12,9,10,lamp,lamp,0)
  }
  if(cap.kind==='dreadnought'){
    // Paired armored prows and the spine around the reactor housing.
    for(const s of [-1,1]){
      f=halves[s<0?0:1]
      f.loft([[-687,s*68,-5,19,79],[-428,s*118,21,101,166],[-258,s*135,14,88,177]],main,shell,lower,.37,livery)
      f.loft([[-658,s*65,.7,16,22],[-477,s*132,23,104,31],[-392,s*157,36,61,29]],dark,enemyLight(),lower,.19)
      if(!low)channel(s*74,111,172,42,290)
      f.loft([[135,s*202,4,71,103],[330,s*243,4,67,209],[594,s*207,27,41,139]],livery,shell,dark,.52)
      f.pipe([s*186,63,225],[s*214,88,553],9,rim)
    }
  }
  return halves.map(m=>m.compile())
}
function enemyLight(){return lit(0xff392c)}


export type Part=System|'wreck'|'armor'

/** All module sockets take an interchangeable unit-radius insert. Small
 * beveled surfaces keep the same texel density as the larger hulls. */
function insert(type:Part,team:Side){
  const f=new Foundry(1.85)
  const main=team?0x94949f:sunlit
  const bars=team?0xc12c34:safety
  const energy=team?lit(0xff3828):aqua
  const ion=team?lit(0xff6377):lit(0x99f6ff)
  const glow=team?lit(0xff9c82):lit(0xe0fbff)
  const bank=team?windowLight(0xffb394):windowLight(0xacf9ff)
  function socket(r=1){
    f.lathe(0,0,[[-.99,r*.69],[-.52,r*.94],[-.41,r],[-.29,r],[-.21,r*.88]],[base,rim,dark,bone,base],10,true)
  }
  switch(type){
    case 'shield':{
      socket()
      // Three pylons cradle a luminous, faceted flux spindle.
      f.lathe(0,0,[[-.27,.76],[-.04,.69],[.004,.68],[.039,.63],[.079,.51]],[dark,bars,ion,pit,rim],12,true)
      f.lathe(0,0,[[.06,.13],[.45,.43],[.54,.43],[.91,.05]],[ion,glow,energy,glow],8,true)
      for(let i=0;i<3;i++) {
        f.place([0,0,0],[0,2*Math.PI*i/3,0],()=>{
          f.fin([[-.36,-.21],[.23,-.17],[.83,-.085],[.83,.085],[.19,.18],[-.36,.25]],.736,.22,main,base)
          f.fin([[-.11,-.12],[.63,-.064],[.56,.045],[-.14,.12]],.858,.041,bars,bars)
          f.pipe([.736,.88,0],[.736,.68,0],.078,ion)
          f.pipe([.85,.45,.066],[.85,.023,.145],.029,glow)
        })
      }
      break
    }
    case 'battery':
    case 'defense':{
      socket(.96)
      const heavy=type==='battery'
      f.lathe(0,0,[[-.29,.72],[-.18,.78],[-.08,.67]],[dark,bars,base],10,true)
      f.loft([[-.49,0,.14,.91,.48],[-.18,0,.19,1.38,.83],[.58,0,.16,1.3,.76],[.82,0,.1,.73,.51]],main,base,dark,.32,rim)
      f.deck(0,.59,.2,.44,.091,.55,dark,dark,0)
      f.deck(0,.64,.2,.29,.028,.41,bank,base,0)
      f.mirror(()=>{
        const x=heavy?.4:.45
        f.place([x,.23,-.28],[heavy?.18:.28,0,0],()=>{
          f.lathe(0,0,[[-1.33,.103],[-1.25,.138],[-1.21,.133],[-1.18,.079],[-.63,.091],[-.44,.182],[.08,.184]],[ion,dark,bars,base,chrome,rim],8)
          f.lathe(0,0,[[-1.015,.091],[-.92,.097]],energy,8)
          f.lathe(0,0,[[-.85,.092],[-.68,.113]],dark,8)
          if(heavy){
            f.lathe(0,.24,[[-1.07,.073],[-.89,.092],[-.36,.091],[0,.121]],[energy,base,chrome],7)
          }
        })
        f.deck(.67,.255,.21,.23,.64,.69,bars,base,.08)
        f.deck(.677,.582,.27,.145,.04,.42,main,main,0)
        f.deck(.72,.29,-.16,.07,.14,.069,energy,energy,0)
      })
      break
    }
    case 'bridge':{
      socket()
      f.loft([[-.7,0,.18,1.1,.42],[-.43,0,.15,2,.64],[.39,0,.14,1.77,.71],[.67,0,.19,.97,.57]],main,base,dark,.33,chrome)
      f.loft([[-.716,0,.21,1.18,.12],[-.46,0,.22,2.07,.13],[.38,0,.22,1.81,.14],[.58,0,.22,1.24,.09]],glass(0x273341),bank,bank,.12)
      f.deck(0,.5,0,1.21,.17,.85,main,base,.12)
      f.mirror(()=>{
        f.lathe(.43,.211,[[.51,.06],[.77,.049],[.86,.033],[1.29,.014]],[base,rim,base],6,true)
        f.lathe(.43,.211,[[1.26,.027],[1.37,.025]],energy,6,true)
        f.deck(.35,.611,-.12,.081,.044,.35,bars,bars,0)
      })
      break
    }
    case 'engine':{
      for(const s of [-1,1]){
        for(let i=0;i<2;i++){
          const x=.65*s, y=-.46+i*.98,r=i?.58:.41
          f.place([x,y,0],[0,0,0],()=>{
            f.lathe(0,0,[[-1.65,1.14],[-.22,1.03],[-.17,1],[.12,.98],[.17,.93],[.58,.87],[.66,.8],[.68,.73],[.33,.59]],[rim,dark,bars,dark,chrome,main,base,dark,ion],12)
            f.lathe(0,0,[[.34,.55],[.52,.47],[.57,.26]], [energy,ion,glow],12)
          },[r,r,r])
        }
      }
      break
    }
    case 'hangar':{
      for(const s of [-1,1]){
        f.deck(1.06*s,0,0,.31,1.58,1.05,main,base,.09)
        f.deck(.913*s,0,-.54,.087,1.37,.099,energy,energy,0)
        f.deck(1.075*s,.18,-.56,.132,.61,.07,bars,bars,0)
        f.deck(0,.79*s,0,2.52,.22,1.23,main,rim,.08)
        f.deck(0,.69*s,-.62,1.93,.076,.075,ion,ion,0)
        f.deck(s*.661,-.661,-.013,.067,.04,1.16,energy,energy,0)
      }
      for(let i=-2;i<=2;i++)f.deck(i*.41,.97,-.16,.236,.13,.52,base,base,0)
      if(team){
        f.deck(0,0,.32,1.85,1.57,.24,pit,pit,0)
        f.deck(0,0,.17,1.33,.39,.093,energy,energy,0)
      }
      break
    }
    case 'core':{
      socket()
      f.lathe(0,0,[[-.28,.74],[-.16,.71],[-.12,.61]],[base,energy,dark],12,true)
      f.lathe(0,0,[[-.14,.34],[.24,.61],[.43,.57],[.68,.32],[.73,.19]],[energy,glow,lit(0xffb139),glow,lit(0xffefd8)],10,true)
      for(let i=0;i<8;i++){
        f.place([0,0,0],[0,Math.PI*i/4,0],()=>{
          f.pipe([.78,-.31,0],[.69,.61,0],.068,base)
          f.pipe([.69,.61,0],[.48,.82,0],.043,main)
          f.pipe([.48,.82,0],[.43,.84,0],.048,lamp)
        })
      }
      break
    }
    case 'armor':{
      socket()
      f.lathe(0,0,[[-.36,.91],[-.04,.94],[.09,.93],[.66,.62],[.78,.5]],[rim,bars,base,main,rim],10,true)
      f.lathe(0,0,[[.76,.37],[.84,.3],[.88,.29]],[base,dark,bars],10,true)
      for(let i=0;i<10;i++){
        f.place([0,0,0],[0,Math.PI*i/5,0],()=>{
          f.pipe([.91,.06,0],[.59,.68,0],.072,rim)
          f.pipe([.59,.68,0],[.39,.75,0],.059,main)
        })
      }
      break
    }
    case 'wreck':{
      const burnt=metal(0x1f1b1d),char=trim(0x100d14)
      const rng=random(402)
      f.lathe(0,0,[[-.9,.7],[-.36,.94],[-.21,1],[-.12,.8],[-.22,.57]],[dark,burnt,dark,burnt,char],10,true)
      for(let i=0;i<12;i++){
        f.place([0,0,0],[0,Math.PI*i/6,0],()=>{
          f.pipe([.76,-.41,0],[.65+rng()*.47,rng()*.59-.18,rng()*.39],rng()*.147+.043,i%3?burnt:base,5)
          f.deck(.45*rng(),-.19+rng()*.08,0,.34,.061,.069,lit(0xf7520e),char,0)
        })
      }
      break
    }
  }
  return f.compile()
}

// Distant modules retain the glowing sockets, moving twin barrels, colors
// and silhouette of each target without drawing its recessed fittings.
function distantInsert(type:Part,team:Side){
  const f=new Foundry(1.8)
  const main=team?0x94949f:sunlit
  const bars=team?0xc12c34:safety
  const energy=team?lit(0xff3828):aqua
  const glow=team?lit(0xffcab5):lit(0xdeffff)
  const bank=team?windowLight(0xffb394):windowLight(0xacf9ff)
  if(type!=='hangar'&&type!=='engine'&&type!=='wreck'){
    f.lathe(0,0,[[-.84,.72],[-.32,.98],[-.16,.89]],[base,bars,dark],6,true)
  }
  switch(type){
    case 'shield':
      f.lathe(0,0,[[-.21,.64],[.42,.49],[.85,.08]],[energy,glow],6,true)
      for(let i=0;i<3;i++)f.place([0,0,0],[0,i*2.0944,0],()=>{
        f.plate([[-.25,-.23],[.82,-.08],[.82,.08],[-.26,.23]],.71,.22,main,base,0,true)
      })
      break
    case 'battery':case 'defense':
      f.loft([[-.48,0,.15,1.19,.70],[.43,0,.17,1.48,.82],[.78,0,.1,.87,.43]],main,base,dark,.27,bars)
      f.mirror(()=>{
        const heavy=type==='battery'
        f.place([.41,.26,-.22],[heavy?.18:.28,0,0],()=>{
          f.lathe(0,0,[[-1.33,.125],[-1.12,.113],[.01,.17]],[energy,chrome],5)
          if(heavy)f.pipe([0,.22,-1.09],[0,.22,0],.085,base,4)
        })
      })
      break
    case 'bridge':
      f.loft([[-.68,0,.17,1.23,.51],[-.2,0,.18,1.98,.79],[.61,0,.14,1.62,.57]],main,base,dark,.21,rim)
      f.deck(0,.23,-.49,1.84,.12,.47,bank,bank,0)
      f.mirror(()=>f.pipe([.42,.5,.11],[.42,1.3,.11],.05,main,4))
      break
    case 'engine':
      f.mirror(()=>{
        for(let i=0;i<2;i++){
          const r=i?.58:.41
          f.lathe(.65,-.46+i*.98,[[-r*1.65,1.05*r],[.22*r,.94*r],[.68*r,.73*r]],[rim,base,energy],7)
        }
      })
      break
    case 'hangar':
      f.mirror(()=>{
        f.deck(1.06,0,0,.31,1.58,1.05,main,base,0)
        f.deck(.918,0,-.54,.091,1.37,.099,energy,energy,0)
      })
      for(const s of [-1,1]){
        f.deck(0,.79*s,0,2.52,.22,1.23,main,rim,0)
        f.deck(0,.69*s,-.62,1.93,.076,.075,glow,glow,0)
      }
      if(team){
        f.deck(0,0,.32,1.85,1.57,.24,pit,pit,0)
        f.deck(0,0,.17,1.33,.39,.093,energy,energy,0)
      }
      break
    case 'core':
      f.lathe(0,0,[[-.14,.59],[.41,.61],[.81,.27]],[energy,glow,lamp],8,true)
      for(let i=0;i<6;i++)f.place([0,0,0],[0,Math.PI*i/3,0],()=>f.pipe([.76,-.26,0],[.57,.77,0],.085,base,4))
      break
    case 'armor':
      f.lathe(0,0,[[-.26,.94],[.03,.9],[.66,.62],[.82,.3]],[bars,main,rim,base],8,true)
      break
    case 'wreck':
      f.lathe(0,0,[[-.78,.69],[-.18,.97],[-.14,.69]], [dark,trim(0x271b15),pit],7,true)
      for(let i=0;i<6;i++)f.place([0,0,0],[0,i*1.047,0],()=>f.pipe([.78,-.39,0],[.84,.14+Math.sin(i*75)*.34,.17],.09,i%2?base:dark,4))
      break
  }
  return f.compile()
}

export class Shipyard {
  private cache=new Map<string,BufferGeometry[]>()
  private modules=new Map<string,BufferGeometry>()
  hull(cap:Capital,low=false) {
    const key=low?cap.kind+'lod':cap.kind
    let hull=this.cache.get(key)
    if(!hull){
      hull=forge(cap,low)
      this.cache.set(key,hull)
    }
    return hull
  }
  part(type:Part,team:Side,low=false) {
    const key=type+team+(low?'lod':'')
    let part=this.modules.get(key)
    if(!part){
      part=low?distantInsert(type,team):insert(type,team)
      this.modules.set(key,part)
    }
    return part
  }
}

