import type { BufferGeometry } from 'three'
import type { ShipClass, Side } from '../game/data'
import { Foundry, glass, lit, metal, trim } from './foundry'
import type { Point } from './foundry'

type Exhaust = [number, number, number, number]
export interface Airframe {
  mesh: BufferGeometry
  jets: Exhaust[]
  guns: Point[]
}
export type Fidelity = 0 | 1 | 2

const pearl=0xe8e8df, ash=0xa7b2bd, snow=0xf3f4ea
const red=0xff5314, amber=0xff8c18, stripe=0xec4009
const hull=0x455264, graphite=metal(0x242d3c), black=metal(0x0e1420)
const titanium=metal(0x707782), copper=metal(0xad5d38), under=0x182233
const seam=trim(0x09101d), ice=lit(0x47ddff), signal=lit(0xff6733)
const ruby=lit(0xff1836), enemyShell=0x6c192a, iron=0x36333f, blade=0xa2333d

export function makeCraft(kind:ShipClass,side:Side,lod:Fidelity=2):Airframe {
  const f=new Foundry(kind==='gunship'?9:6.8,lod!==2)
  const jets:Exhaust[]=[]
  const guns:Point[]=[]
  const high=lod===2
  const mid=lod>=1
  const hot=side?ruby:ice
  const primary=side?iron:pearl
  const accent=side?blade:red

  function motor(x:number,y:number,z:number,r:number,trimColor=graphite) {
    const n=high?16:mid?10:6
    const at=(d:number)=>z+d*r
    f.lathe(x,y,[[at(-2.16),r*.64],[at(-1.36),r],[at(-.48),r*.92],[z,r*.79]],mid?[graphite,trimColor,black,black]:graphite,n)
    if(mid){
      f.lathe(x,y,[[at(-.86),r*.984],[at(-.68),r*.986],[at(-.61),r*.949]], [titanium,black],n)
      f.lathe(x,y,[[at(-.61),r*.96],[at(-.51),r*.946]],hot,n)
      f.lathe(x,y,[[at(-.49),r*.967],[at(-.31),r*.953],[at(.016),r*.848]], [graphite,titanium,black],n)
      if(high) {
        for(let i=0;i<n;i++) {
          f.place([x,y,z],[0,0,i*Math.PI*2/n],()=>{
            f.plate([[-.135*r,-.46*r],[.135*r,-.46*r],[.094*r,.07*r],[-.094*r,.07*r]],.934*r,.087*r,graphite,black,.066)
          })
        }
        f.lathe(x,y,[[at(.02),r*.806],[at(.09),r*.774]],black,n)
      }
    }
    f.lathe(x,y,[[at(.10),r*.7],[at(.16),r*.628]],hot,n)
    if(mid) f.lathe(x,y,[[at(.165),r*.52],[at(.23),r*.39]],lit(side?0xffadb3:0xc5ffff),n)
    jets.push([x,y,at(.23),r*.84])
  }
  function pairMotors(x:number,y:number,z:number,r:number,paint=graphite) {
    motor(x,y,z,r,paint);motor(-x,y,z,r,paint)
  }

  function weapon(x:number,y:number,z:number,r:number,length:number) {
    const n=high?10:6
    f.lathe(x,y,[[z,r*.77],[z+length*.73,r],[z+length,r*1.4]],mid?[titanium,graphite]:graphite,n)
    if (mid) {
      f.lathe(x,y,[[z-.14,r*1.11],[z+.11,r*1.26],[z+length*.22,r*1.14]], [black,graphite,titanium],n)
      f.lathe(x,y,[[z-.175,r*.64],[z-.13,r*.59]],hot,n)
      if(high) {
        f.lathe(x,y,[[z+.05,r*1.28],[z+.105,r*1.28]],titanium,n)
        f.lathe(x,y,[[z+length*.27,r*.88],[z+length*.33,r*.91]],hot,n)
        for(let i=0;i<5;i++) {
          const d=z+length*(.54+.044*i)
          f.lathe(x,y,[[d,r*1.125],[d+.045,r*1.125]],black,n)
        }
        f.pipe([x+r*.91,y,z+length*.4],[x+r*1.32,y,z+length*1.1],r*.18,copper)
      }
    }
  }
  function cannons(x:number,y:number,z:number,r:number,length:number) {
    f.mirror(()=>weapon(x,y,z,r,length))
    guns.push([x,y,z],[-x,y,z])
  }

  function cockpit(z:number,y:number,w:number,len:number,h:number) {
    const a=z-len*.5
    f.place([0,y,a],[0,0,0],()=>{
      f.loft([[-.05,0,.02,.33,.04],[.43,0,.17,1.17,.53],[.93,0,.23,1.22,.62],[1.21,0,.11,1,.54]],graphite,black,graphite,.43)
      const canopy=glass(0x061a2e)
      f.loft([[0,0,.16,.34,.04],[.39,0,.55,.94,.78],[.72,0,.64,1,.84],[.94,0,.58,1.02,.77]],canopy,canopy,black,.52)
      if(mid) {
        f.loft([[.91,0,.60,1.05,.86],[1.03,0,.54,1.08,.78],[1.35,0,.19,.88,.53]],primary,hull,black,.5)
        f.loft([[.70,0,.63,1.022,.89],[.73,0,.63,1.023,.89]],graphite,titanium,black,.52)
        f.mirror(()=>{
          f.pipe([.164,.18,0],[.47,.58,.39],.023,titanium)
          f.pipe([.47,.58,.39],[.51,.64,.92],.028,graphite)
          f.pipe([.164,.16,0],[.49,.26,.39],.032,graphite)
          if(high) {
            f.pipe([.08,.20,.002],[.223,.94,.39],.013,graphite)
            f.pipe([.223,.94,.39],[.238,1.06,.72],.018,graphite)
            f.pipe([.238,1.06,.72],[.249,.99,.93],.019,graphite)
            f.pipe([.462,.4,.37],[.53,.42,.88],.02,titanium)
            f.deck(.48,.47,.51,.04,.044,.11,hot,hot,0)
          }
        })
      }
    },[w,h,len])
  }

  function rocket(x:number,y:number,z:number,r:number,len:number) {
    f.lathe(x,y,[[z,r*.22],[z+len*.21,r],[z+len*.87,r],[z+len,r*.78]], [accent,ash,graphite,black],high?10:6)
    if(high){
      f.lathe(x,y,[[z+len*.25,r*1.016],[z+len*.31,r*1.016]],amber)
      f.lathe(x,y,[[z+len*.77,r*1.016],[z+len*.84,r*1.016]],titanium)
      f.place([x,y,z],[0,0,0],()=>{
        f.plate([[0,.64],[1.75,.82],[1.95,.95],[-1.95,.95],[-1.75,.82]],0,.14,hull)
        f.fin([[0,.64],[1.75,.82],[1.95,.95],[-1.95,.95],[-1.75,.82]],0,.14,hull)
      },[r,r,len])
    }
  }

  function turret(x:number,y:number,z:number,r:number,rear=false) {
    f.place([x,y,z],[0,rear?Math.PI:0,0],()=>{
      f.lathe(0,0,[[-.32,1.08],[.14,1.06],[.36,.84]], [black,titanium,graphite],mid?12:6,true)
      f.loft([[-.58,0,.51,1.42,.57],[.22,0,.54,1.58,.86],[.71,0,.46,1.35,.55]],primary,hull,black)
      f.mirror(()=>{
        if(high) weapon(.44,.58,-2.31,.127,2.4)
        else f.lathe(.44,.58,[[-2.31,.13],[-.44,.22]],titanium,5)
      })
      if(mid) f.deck(0,.976,.18,.43,.047,.24,hot,graphite)
    },[r,r,r])
  }

  function vent(x:number,y:number,z:number,w:number,h:number,count:number) {
    f.deck(x,y,z,w,.07,h,black,titanium,.08)
    if(high) {
      for(let i=0;i<count;i++) {
        const t=(i+.5)/count
        f.deck(x,y+.042,z-h*.45+t*h*.9,w*.87,.049,h*.39/count,i===0?copper:hull,graphite,0)
      }
    }
  }

  function pennant(x:number,y:number,z:number,s:number,col:number) {
    f.place([x,y,z],[0,0,0],()=>{
      f.face([[-.51,0,.29],[-.08,0,-.68],[-.08,0,-.11]],col)
      f.face([[.51,0,.29],[.08,0,-.68],[.08,0,-.11]],col)
      f.face([[0,0,-.03],[.19,0,.18],[0,0,.53],[-.19,0,.18]],col)
    },[s,s,s])
  }

  function strike() {
    // A long, narrow forward chine leads into raised shoulder intakes.
    f.loft([[-8.73,0,-.22,.30,.25],[-7.9,0,-.18,1.18,.76],[-3.66,0,-.06,2.31,1.48],[-.84,0,-.05,3.3,1.94],[2.69,0,-.11,3.82,1.81],[5.29,0,-.14,3.15,1.32]],pearl,hull,graphite,.33,ash)
    f.loft([[-8.69,0,-.08,.35,.14],[-7.9,0,.19,.93,.22],[-4,0,.61,1.63,.4],[-1.36,0,.79,2.46,.35]],snow,ash,graphite,.34)
    f.loft([[-8.86,0,-.20,.22,.19],[-8.11,0,-.04,.79,.49]],graphite,black)
    cockpit(-2.04,.81,1.87,4.47,1.07)
    f.loft([[.37,0,1.11,1.93,.94],[1.39,0,1.14,1.87,1.13],[3.98,0,.98,1.5,.86],[5.51,0,.59,1.03,.59]],ash,hull,black,.49)
    f.mirror(()=>{
      // Broad, double-cranked delta with dark trailing-edge flaps.
      f.plate([[.68,-2.8],[1.96,-2.74],[5.29,-.49],[8.74,3.1],[8.56,4.71],[4.88,4.17],[1.93,4.43]],-.25,.64,hull,graphite,.039)
      f.plate([[2.59,-1.92],[5.22,-.41],[8.68,3.10],[8.62,4.37],[4.13,3.29],[2.63,1.86]],.083,.28,pearl,ash,.031)
      f.plate([[2.84,-1.49],[3.98,-.86],[5.99,1.54],[4.67,1.94],[3.12,.34]],.236,.093,ash,hull,.03)
      f.plate([[5.12,-.40],[5.79,.19],[6.84,3.97],[5.49,3.67]],.246,.048,red,red)
      f.plate([[5.99,.40],[6.19,.61],[7.24,4.07],[7.02,4.02]],.246,.049,stripe,stripe)
      f.plate([[7.36,1.92],[8.72,3.08],[8.6,4.48],[8.03,4.3]],.23,.12,graphite,black,.06)
      f.plate([[.67,-5.97],[1.16,-4.13],[2.62,-1.88],[2.87,2.68],[1.09,2.05]],.044,.72,ash,hull,.1)
      f.loft([[-4.91,1.05,-.021,.33,.39],[-2.5,1.54,.32,.69,.79],[-1,1.71,.41,1.02,1.13],[1.68,1.88,.33,1.43,1.16],[4.67,1.91,.2,1.42,.86]],pearl,ash,hull,.31)
      f.loft([[-1.67,2.57,.34,1.41,.94],[-1.32,2.54,.44,1.75,1.52],[1.68,2.43,.44,2.04,1.94],[4.43,2.31,.38,1.93,1.91]],graphite,black,black,.38)
      f.loft([[-1.36,2.50,.48,1.75,1.46],[-.12,2.47,.59,1.95,1.62],[2.47,2.35,.52,2.06,1.78],[4.27,2.31,.34,1.96,1.97]],pearl,ash,graphite,.39)
      f.loft([[-1.69,2.56,.37,1.11,.68],[-1.56,2.56,.39,1.29,.82]],black,black)
      f.loft([[-1.72,2.56,.44,.96,.075],[-1.68,2.56,.46,.99,.14]],ice,ice)
      f.loft([[-2.91,3.92,-.11,.34,.39],[-.91,4.05,.074,.96,1.06],[1.72,4.11,.092,1.08,.99],[3.99,4.17,-.048,.71,.56]],pearl,graphite,hull,.38,ash)
      f.loft([[-1.53,4.04,.052,.87,.98],[-.98,4.05,.095,.99,1.12]],red,stripe,hull,.33)
      f.loft([[.6,2.43,.68,2.01,1.60],[1.19,2.42,.67,2.07,1.6]],red,stripe,graphite,.39)
      f.place([2.79,1.06,2.4],[0,0,-.44],()=>{
        f.fin([[0,-1.23],[2.51,1.16],[2.43,1.98],[.47,1.32],[0,1.13]],0,.23,pearl,graphite)
        f.fin([[1.45,.21],[1.96,.72],[1.81,1.8],[1.21,1.62]],0,.25,red,stripe)
        f.fin([[2.20,.94],[2.54,1.15],[2.44,1.99],[2.11,1.87]],0,.268,graphite,graphite)
      })
      if(mid) {
        f.plate([[4.5,2.88],[8.09,3.89],[8.14,4.54],[4.57,4.09]],-.01,.14,hull,black,.02)
        f.plate([[4.68,3.05],[5.31,3.21],[5.25,4.12],[4.72,4.09]],.077,.12,ash,hull,.02)
        f.loft([[-7.86,.47,-.075,.059,.16],[-4.3,.98,.19,.16,.34],[-2.32,1.24,.51,.185,.48],[-1.31,1.41,.68,.135,.4]],red,stripe,graphite,.32)
        f.loft([[1.98,1.04,.86,.55,.51],[3.41,1.05,.96,.6,.71],[5.56,.94,.51,.54,.48]],pearl,ash,hull)
        f.lathe(8.35,.18,[[1.64,.064],[2.71,.12],[3.07,.21],[4.86,.18],[5.34,.06]],[titanium,black,ash,graphite,black],8)
        f.lathe(8.35,.18,[[3.79,.22],[4.09,.225]],ice,8)
        f.lathe(8.35,.18,[[1.61,.078],[1.75,.081]],signal,8)
        f.deck(5.35,-.46,1.56,1.21,.36,2.9,graphite,black)
        rocket(5.01,-.79,-.72,.26,4.21)
        rocket(5.70,-.79,-.19,.25,3.86)
        f.plate([[1.21,-2.48],[1.73,-1.6],[1.72,-.19],[1.25,.23]],.952,.104,ash,graphite,.07)
        f.deck(2.35,1.36,2.7,1.16,.12,2.25,pearl,titanium)
        vent(2.29,1.445,2.41,.89,1.22,6)
        f.deck(2.31,1.423,3.46,.57,.066,.16,ice,black)
        f.deck(4.1,.596,1.02,.39,.1,2.4,hull,titanium)
        f.deck(4.14,.62,1.04,.21,.08,1.78,graphite,black)
        pennant(7.23,.30,2.86,.88,graphite)
      }
      if(high) {
        f.deck(4.13,.68,1.86,.15,.057,.38,ice,ice)
        for(let i=0;i<4;i++){
          f.plate([[6.27+i*.31,3.93+i*.08],[6.5+i*.31,3.993+i*.08],[6.5+i*.31,4.23+i*.04],[6.23+i*.31,4.18+i*.04]],.118,.019,graphite)
          f.deck(2.16+i*.12,1.457,3.20,.073,.025,.113,i<2?stripe:hull,graphite,0)
          f.deck(3.53,.57,.99+i*.37,.144,.19,.12,graphite,black)
        }
        f.lathe(4.11,.015,[[3.92,.29],[4.11,.32],[4.5,.264],[4.71,.176]],[titanium,graphite,black,ice],12)
        f.lathe(4.11,.015,[[4.70,.126],[4.735,.11]],ice,12)
        f.pipe([1.29,1.09,1.41],[1.38,1.06,4.21],.065,copper)
        f.pipe([1.42,.985,1.31],[1.51,.86,4.83],.079,titanium)
        for(let i=0;i<5;i++){
          f.deck(1.46,1.11,1.84+i*.33,.34,.079,.18,graphite,black,.063)
          f.deck(2.57, .41+i*.09,-1.73,.89,.03,.064,i===2?ice:hull,hull,0)
        }
        f.pipe([2.74,.23,4.46],[2.81,.12,5.71],.067,copper)
        f.pipe([3.08,.41,3.43],[3.11,.41,5.39],.084,titanium)
        f.plate([[3.1,3.33],[3.56,3],[3.79,4.98],[3.42,5.36]],.42,.22,ash,graphite,.12)
        f.pipe([1.58,.86,-1.47],[1.62,1.04,-.69],.058,titanium)
        f.pipe([1.52,.72,-2.12],[1.59,.92,-1.12],.027,amber)
        f.plate([[5.46,.36],[5.58,.55],[5.81,1.94],[5.65,1.71]],.282,.015,pearl)
        f.face([[.03,.317,-7.55],[.39,.317,-7.55],[.692,.798,-4.2],[.43,.798,-4.2]],red)
      }
    })
    if(mid){
      f.deck(0,1.72,1.53,.83,.09,1.31,graphite,black)
      vent(0,1.79,1.51,.63,1.04,6)
      f.deck(0,1.45,3.1,.62,.18,1.22,graphite,titanium)
      f.deck(0,1.55,3.075,.21,.04,.88,ice,graphite,.088)
      f.loft([[4.4,0,.32,1.07,1.16],[5.7,0,.25,1.29,1.07],[6.28,0,.11,.98,.69]],hull,graphite,under,.42)
      f.lathe(0,.14,[[5.88,.47],[6.32,.39],[6.48,.42]], [black,titanium,black])
      f.lathe(0,.14,[[6.47,.33],[6.51,.29]],ice)
    }
    pairMotors(2.26,.32,6.41,1.23,hull)
    cannons(3.92,-.11,-6.3,.18,3.93)
  }


  function interceptor() {
    // The Kestrel's long nacelles sit high over two independent knife wings.
    f.loft([[-8.24,0,-.27,.23,.19],[-5.54,0,-.15,1.26,.71],[-1.63,0,.1,2.68,1.66],[1.13,0,.02,2.37,1.6],[4.4,0,.19,1.28,.86]],pearl,hull,under,.49,ash)
    f.loft([[-7.91,0,-.13,.174,.15],[-4,0,.55,.68,.26],[-2.1,0,.91,.72,.18]],red,stripe,graphite)
    cockpit(-1.41,.77,1.72,3.36,1.04)
    f.loft([[-.16,0,1.09,1.88,1.06],[1.29,0,1.07,1.71,1.18],[4.01,0,.44,.66,.49]],pearl,hull,black,.39)
    f.mirror(()=>{
      f.plate([[.7,-4.85],[1.53,-4.1],[2.81,-1.56],[3.17,2.07],[.73,3.86]],.14,.68,ash,hull,.13)
      f.plate([[1.33,-3.55],[3.35,-2.34],[7.85,4.85],[7.93,6.37],[3.22,3.06],[1.31,2.48]],-.18,.38,pearl,graphite,.064)
      f.plate([[3.44,-2.17],[7.87,4.8],[7.93,6.04],[5.42,2.25]],.086,.18,ash,hull,.044)
      f.plate([[4.14,-.87],[5.16,.71],[6.63,5.43],[5.32,4.55]],.158,.13,red,stripe)
      f.plate([[5.21,.78],[5.55,1.33],[7.16,5.81],[6.97,5.73]],.153,.09,red,stripe)
      f.plate([[6.77,3.16],[7.91,4.85],[8.02,6.96],[7.48,6.12]],.15,.24,graphite,black,.064)
      f.plate([[.69,-4.04],[2.35,-4.2],[3.32,-3.42],[2.96,-2.7],[1.62,-1.2]],.35,.23,pearl,hull,.03)
      f.loft([[-3.57,2.42,.12,.91,.81],[-1.84,2.45,.4,1.88,1.62],[1.31,2.43,.46,2.25,2.11],[4.29,2.47,.53,2.13,1.94]],graphite,graphite,black,.29)
      f.loft([[-3.28,2.41,.55,1.11,.46],[-1.15,2.44,.76,1.96,1.45],[.89,2.44,.78,2.21,1.63],[3.46,2.45,.77,2.04,1.48]],ash,hull,black,.36,pearl)
      f.loft([[-2.98,2.4,.64,.31,.39],[-1.12,2.44,1.34,.41,.43],[.58,2.44,1.44,.54,.39],[2.13,2.45,1.39,.56,.38]],red,red,hull)
      f.loft([[-4.86,3.58,.22,.34,.41],[-3.79,3.57,.16,.67,.82],[-.71,3.71,.1,.61,.65],[1.2,3.73,.02,.32,.34]],pearl,ash,graphite)
      f.loft([[-3.7,3.57,.16,.72,.87],[-3.12,3.59,.14,.698,.85]],red,stripe,hull)
      f.loft([[-2.11,1.36,-.11,.45,.72],[.23,1.34,-.26,.94,.96],[3.42,1.35,-.32,1.25,1.01]],graphite,hull,black)
      f.place([2.99,1.07,2.88],[0,0,-.61],()=>{
        f.fin([[0,-1.05],[1.98,2.64],[1.92,3.18],[0,2.07]],0,.19,pearl,hull)
        f.fin([[1.19,1.04],[1.88,2.43],[1.82,3.12],[1.49,2.92]],0,.207,red,stripe)
      })
      if(mid){
        f.lathe(2.44,.28,[[-3.49,.47],[-3.1,.74]],black)
        f.lathe(2.44,.28,[[-3.53,.31],[-3.48,.37]],ice)
        f.deck(7.78,.22,5.41,.24,.21,1.31,graphite,hull)
        f.deck(7.78,.352,5.7,.14,.1,.56,ice)
        f.pipe([1.02,.68,-2.38],[1.21,.68,2.88],.093,titanium)
        f.pipe([1.52,.81,-1.45],[1.51,.78,3.8],.068,copper)
        f.pipe([1.69,1.03,-1.03],[1.69,1.26,3.72],.085,graphite)
        vent(2.45,1.59,2.22,.98,1.34,7)
        f.loft([[2.95,2.46,1.44,1.01,.36],[3.64,2.45,1.11,.76,.88]],pearl,ash,hull)
        f.deck(2.45,1.62,3.23,.54,.093,.135,ice)
        f.plate([[3.85,.34],[4.29,1.08],[5.18,3.98],[4.26,3.61]],.069,.11,hull,black)
        f.plate([[3.69,-.08],[3.79,.26],[4.06,2.98],[3.75,2.93]],.137,.19,graphite,hull)
        pennant(5.27,.298,2.71,.58,snow)
        if(high){
          for(let j=0;j<6;j++){
            f.deck(3.41,.92,-.15+j*.52,.14,.11,.36,titanium,hull,0)
            f.deck(1.34,.72,-.21+j*.35,.39,.15,.17,hull,graphite)
          }
          f.pipe([3.24,.04,-3.93],[3.41,.26,-1.16],.051,copper)
          f.pipe([3.28,.07,-3.93],[3.45,.4,-1.16],.062,graphite)
          f.deck(3.61,.59,-3.32,.25,.045,.78,seam,black)
          f.deck(3.61,.62,-3.52,.17,.041,.19,signal)
        }
      }
    })
    vent(0,1.67,1.04,.68,1.13,7)
    pairMotors(2.46,.56,5.72,1.264,ash)
    pairMotors(1.02,-.32,4.18,.58)
    cannons(3.58,.22,-6.91,.144,2.54)
  }

  function bomber() {
    // Deep central bomb bay, broad shoulders, tail gun and armored outriggers.
    f.loft([[-8.42,0,-.25,1.9,1.03],[-6.83,0,-.09,3.64,2.06],[-2.27,0,.04,4.63,3.4],[2.73,0,.26,5.24,3.44],[6.62,0,.32,4.72,2.83],[8.39,0,.31,2.78,1.51]],ash,hull,black,.33)
    f.loft([[-8.59,0,.14,1.91,.52],[-6.71,0,.9,3.11,.93],[-4.9,0,1.41,3.29,.82],[-1.26,0,1.76,3.71,.44]],pearl,ash,hull,.28)
    cockpit(-4.28,1.42,2.79,4.36,1.37)
    f.loft([[-2.14,0,1.74,2.91,1.43],[.32,0,1.86,3.88,1.71],[4.19,0,1.94,3.95,1.29],[6.29,0,1.39,2.82,.93]],pearl,hull,graphite,.36,ash)
    f.loft([[-6.3,0,-.83,2.57,1.83],[.83,0,-1.33,4.04,2.1],[6.21,0,-1.09,3.22,1.45]],graphite,ash,graphite,.26)
    f.loft([[-7.12,0,.92,3.03,.71],[-6.47,0,1.15,3.42,.67]],red,stripe,hull)
    f.mirror(()=>{
      f.plate([[1.0,-4.81],[4.75,-2.14],[9.73,1.05],[9.31,5.93],[4.7,6.51],[1.11,6.12]],.47,1.19,hull,graphite,.07)
      f.plate([[2.14,-2.76],[4.09,-2.18],[9.83,1.1],[9.62,4.72],[4.03,4.99],[2.05,4.26]],.99,.53,ash,hull,.035)
      f.plate([[6.03,-.76],[9.86,1.11],[9.74,4.65],[6.42,4.87]],1.26,.29,pearl,hull,.048)
      f.plate([[7.32,-.22],[8.22,.25],[8.34,4.86],[7.55,4.98]],1.39,.209,red,stripe)
      f.plate([[8.46,.41],[8.79,.59],[8.95,4.72],[8.58,4.76]],1.4,.188,stripe,red)
      f.loft([[-4.2,3.53,.55,1.52,1.31],[-2.72,3.84,.77,2.91,2.52],[.34,3.92,.84,3.43,2.84],[4.41,4,.72,3.44,2.64],[6.77,4.01,.73,2.71,2.66]],pearl,hull,graphite,.39,ash)
      f.loft([[-4.43,3.48,.4,1.41,.84],[-4.15,3.53,.43,1.71,1.07]],black,graphite)
      f.loft([[-1.89,3.88,.87,3.22,2.84],[-.47,3.91,.87,3.45,2.91]],red,stripe,graphite,.4)
      f.loft([[-1.85,9.47,.61,.71,.87],[-.17,9.47,.83,1.43,1.64],[4.73,9.42,.62,1.29,1.32],[6.12,9.42,.56,.92,.97]],ash,hull,graphite,.24)
      f.loft([[-1.38,9.47,.77,.76,.81],[-.61,9.47,.83,1.12,1.42]],red,stripe,graphite)
      f.place([9.44,.77,3.05],[0,0,-.14],()=>{
        f.fin([[-1.94,2.47],[2.22,-1.29],[3.28,1.02],[2.93,3.49],[-2.91,3.04]],0,.48,graphite,black)
        f.fin([[.12,-1.18],[1.54,-.96],[3.16,1.17],[2.78,3.43],[.02,3]],0,.61,pearl,hull)
        f.fin([[1.26,-1.05],[2,.12],[1.89,3.32],[.88,3.14]],0,.64,red,stripe)
      })
      // The two forward ordnance drums each carry four recessed torpedo ports.
      f.loft([[-5.13,5.46,-1.02,2.48,2.28],[-4.02,5.45,-1.04,2.97,2.74],[1.01,5.31,-1.03,3.19,2.91],[4.97,5.43,-1.06,2.63,2.17]],ash,hull,graphite,.31,pearl)
      f.loft([[-3.95,5.46,-1.03,3,2.78],[-3.06,5.45,-1.04,3.07,2.85]],red,stripe,graphite)
      f.loft([[-5.36,5.46,-1.02,2.37,2.16],[-5.1,5.46,-1.02,2.51,2.33]],black,black)
      for(let j=0;j<4;j++){
        const x=5.46+(j%2?.55:-.55),y=-1.02+((j/2|0)?.51:-.51)
        f.lathe(x,y,[[-5.61,.46],[-5.34,.5]],[titanium,graphite],8)
        f.lathe(x,y,[[-5.65,.36],[-5.6,.41]],black,8)
        if(mid) f.lathe(x,y,[[-5.68,.23],[-5.65,.32]],j===1?signal:copper,8)
      }
      if(mid){
        f.lathe(3.53,.44,[[-4.46,.43],[-4.37,.5]],black,10)
        f.deck(3.54,.42,-4.49,.65,.12,.06,ice)
        f.deck(3.94,2.11,2.28,1.93,.39,4.44,ash,graphite)
        vent(3.94,2.313,1.75,1.59,2.47,9)
        f.deck(3.94,2.34,3.59,1.16,.095,.32,titanium,hull)
        f.deck(3.94,2.41,3.62,.89,.056,.11,ice)
        f.deck(2.41,1.82,2.48,.48,.22,5.07,graphite,black)
        f.pipe([2.4,2.06,-.29],[2.39,2.01,5.31],.11,copper)
        f.pipe([2.14,2.14,-1.23],[2.14,2.19,4.21],.096,titanium)
        f.pipe([2.68,1.96,-.9],[2.66,1.91,4.81],.13,graphite)
        f.plate([[5.89,1.43],[6.93,1.88],[7.17,4.17],[6.21,4.31]],1.54,.16,hull,graphite,.09)
        pennant(6.55,1.64,3.39,.94,snow)
        f.deck(1.43,-2.13,.23,.7,.45,6.27,hull,graphite)
        for(let i=0;i<4;i++) {
          f.deck(.67,-2.31,-3.17+1.51*i,1.15,.38,1.39,ash,hull,.08)
          f.deck(6.27,1.66,1.89+.21*i,.52,.08,.105,i===3?red:black,graphite,.12)
        }
        if(high){
          vent(9.51,1.6,1.09,.57,1.59,5)
          f.deck(9.41,1.38,-.62,.33,.27,.35,ice,titanium)
          for(let i=0;i<7;i++){
            f.deck(2.32,2.15,-.09+i*.68,.82,.186,.23,ash,hull,.05)
            f.deck(9.48,.11,-.02+i*.64,1.74,.28,.49,graphite,hull)
          }
          f.pipe([4.56,-1.69,2.91],[4.56,-1.59,5.27],.125,copper)
          f.pipe([5.06,-1.89,3.03],[5.08,-1.79,5.47],.16,titanium)
        }
      }
    })
    f.deck(0,2.64,1.36,2.28,.19,2.32,ash,hull)
    if(mid) {
      vent(0,2.71,1,1.57,1.24,6)
      f.deck(0,2.76,2.14,1.49,.065,.24,red)
    }
    turret(0,2.17,5.32,1.26,true)
    pairMotors(4.01,.74,8.03,1.53,ash)
    pairMotors(1.17,-.39,8.22,.86,hull)
    cannons(1.78,-.06,-9.36,.213,4.16)
  }

  function gunship() {
    // The Bastion is a squat escort monitor with a forward bridge, twin side
    // hulls, layered shield projectors and four independent turret nests.
    f.loft([[-11.73,0,-.52,4.71,1.98],[-9.84,0,-.18,7.14,3.8],[-1.7,0,.22,8.89,5.04],[6.1,0,.47,8.22,4.9],[11.1,0,.15,6.31,3.47]],ash,hull,graphite,.32,pearl)
    f.loft([[-12.06,0,-.14,4.48,.74],[-10.5,0,.86,6.78,1.84],[-7.4,0,1.36,7.09,1.6],[-4.91,0,1.78,7.41,1.36]],pearl,hull,under,.43)
    f.loft([[-10.82,0,1.24,5.36,.83],[-8.95,0,2.06,5.97,1.55],[-6.41,0,2.14,6.43,2.18]],graphite,black,graphite)
    f.loft([[-10.77,0,1.44,5.32,.73],[-9.13,0,2.57,5.83,1.22],[-6.84,0,2.46,6.44,1.93]],glass(0x095190),glass(0x084570),graphite,.41)
    f.loft([[-7.84,0,2.98,5.68,1.15],[-5.84,0,2.79,6.67,2.52],[-1.58,0,2.58,6.42,2.78],[2.93,0,2.63,5.49,2.1]],pearl,hull,graphite,.31,ash)
    f.loft([[-11.81,0,.11,.44,.58],[-9.11,0,2.64,.69,1.22],[-7.53,0,2.91,.72,1.21]],titanium,graphite,black)
    f.loft([[-6.7,0,3.47,4.56,.95],[-3.27,0,3.41,4.89,1.22],[.18,0,3.59,3.68,1.16]],red,stripe,hull)
    f.mirror(()=>{
      f.pipe([1.55,1.79,-10.91],[1.89,3.24,-9.14],.12,ash)
      f.pipe([1.89,3.24,-9.14],[2.04,3.37,-7.54],.12,titanium)
      f.plate([[2.41,-7.29],[5.11,-6.44],[9.17,-2.46],[12.17,1],[12.73,7.81],[8.62,9.46],[3.91,8.49]],.51,3.46,hull,graphite,.082)
      f.loft([[-8.71,7.61,-.39,2.54,2.86],[-6.43,7.44,-.09,4.88,4.44],[.14,7.36,.17,5.76,5.68],[6.07,7.52,.4,5.41,5.03],[9.83,7.39,.31,4.49,4.12]],pearl,hull,under,.36,ash)
      f.loft([[-8.84,7.52,.68,2.73,1.16],[-6.54,7.47,1.44,4.24,1.83],[-4.11,7.34,1.74,4.46,1.98]],ash,graphite,black)
      f.loft([[-5.38,7.45,.12,5.24,4.92],[-3.42,7.43,.21,5.54,5.12]],red,stripe,graphite)
      f.loft([[-8.96,7.56,-.95,2.51,1.68],[-8.61,7.56,-.92,3.17,1.98]],black,hull)
      f.loft([[-1.65,11.04,.42,2.48,2.31],[.38,11.49,.82,3.65,3.49],[5.58,11.53,1.06,3.24,3.11],[8.17,11.49,.83,2.73,2.54]],ash,hull,graphite,.31)
      f.loft([[-.14,11.31,.61,3.47,3.39],[.84,11.49,.84,3.72,3.62]],red,stripe,hull)
      f.plate([[12.14,.38],[15.18,3.32],[15.14,8.43],[12.03,7.38]],.38,1.59,pearl,hull,.088)
      f.plate([[13.38,1.31],[14.34,2.22],[14.31,8.12],[13.33,7.74]],1.08,.27,red,stripe)
      f.place([13.56,.64,5.97],[0,0,-.29],()=>{
        f.fin([[-1.7,1.14],[3.14,-2.26],[4.91,.89],[4.42,3.39],[-2.42,2.19]],0,.89,pearl,hull)
        f.fin([[1.99,-1.61],[3.26,-1.81],[2.82,3.14],[1.41,2.92]],0,.94,red,stripe)
        f.fin([[3.83,-.97],[4.94,.78],[4.49,3.41],[3.54,3.23]],0,.97,hull,graphite)
        f.fin([[4.21,.67],[4.5,1.11],[4.23,3.19],[3.92,3.18]],0,.99,ice)
      })
      // Weapon ports each side of both heavy forward cannon barrels.
      f.loft([[-10.16,4.47,-1.01,1.72,1.76],[-6.44,4.67,-.33,2.28,2.75],[1.86,4.23,-.24,2.58,2.48]],graphite,ash,hull)
      for(let i=0;i<3;i++){
        const a=6.74+i*.82
        f.lathe(a,-.86,[[-9.37,.41],[-8.86,.45]],titanium,8)
        f.lathe(a,-.86,[[-9.52,.28],[-9.36,.36]],black,8)
        f.lathe(a,-.86,[[-9.55,.23],[-9.52,.28]],signal,8)
      }
      turret(7.36,2.77,-2.11,1.38)
      turret(11.54,2.38,4.7,1.15,true)
      if(mid) {
        f.deck(7.43,3,2.43,3.23,.53,4.07,pearl,hull)
        vent(7.52,3.29,2.62,2.47,2.91,8)
        f.deck(7.5,2.61,6.08,3.4,.78,2.64,ash,hull)
        pennant(7.52,3.047,6.18,1.69,graphite)
        f.deck(4.82,2.2,1.29,1.01,.59,9.36,black,hull)
        f.pipe([4.73,2.61,-3.18],[4.73,2.58,6.92],.184,titanium)
        f.pipe([4.19,2.71,-2.62],[4.24,2.49,8.48],.152,copper)
        f.deck(4.42,2.55,6.32,1.56,.47,1.17,red,stripe)
        f.deck(11.38,1.44,-1.41,1.74,.19,.41,ice)
        f.deck(2.45,2.87,6.94,1.43,.86,5.02,pearl,hull)
        vent(2.45,3.33,7.89,1.17,2.26,5)
        f.deck(1.66,3.06,9.17,.65,.087,2.67,graphite,titanium)
        f.deck(1.75,3.2,9.26,.38,.19,2.21,ice)
        f.pipe([2.69,1.99,-9.91],[2.98,3.1,-7.39],.131,graphite)
        rocket(10.7,-1.04,-4.24,.52,5.79)
        rocket(11.8,-1.04,-3.91,.52,5.62)
        if(high) {
          for(let i=0;i<6;i++) {
            f.deck(4.47,2.61,-2.66+i*1.26,1.42,.31,.42,hull,black,.13)
            f.deck(9.92,2.37,-1.34+i*1.17,.63,.41,.86,graphite,black)
            f.deck(9.92,2.62,-1.35+i*1.17,.39,.21,.12,ice)
            f.deck(14.41,1.18,3.91+i*.73,.52,.27,.4,titanium,hull)
          }
          f.pipe([12.24,2.19,1.28],[12.24,2.22,4.74],.18,titanium)
          f.pipe([12.71,1.88,1.48],[12.73,1.71,6.38],.16,copper)
          f.deck(4.4,-.3,-8.71,1.11,.39,2.22,red,stripe)
        }
      }
    })
    // Raised circular drone uplink with a radiant cyan emitter.
    f.lathe(0,3.51,[[2.62,2.74],[3.27,2.71],[3.61,2.33],[3.9,2.02],[4.21,1.95],[4.54,1.8]],[graphite,titanium,ice,graphite,ash,black],20,true)
    f.lathe(0,3.51,[[4.54,1.36],[4.64,1.22],[4.94,.65]],ice,16,true)
    for(let i=0;i<8;i++){
      f.place([0,3.8,3.51],[0,Math.PI*i*.25,0],()=>{
        f.deck(0,.36,2.17,.71,1.26,1,pearl,hull)
        if(mid)f.deck(0,1.016,2.17,.48,.093,.53,ice)
      })
    }
    f.deck(0,3.97,-3.41,2.85,.36,3.44,pearl,hull)
    pennant(0,4.17,-3.46,2.3,graphite)
    pairMotors(7.51,.42,12.32,2.29,hull)
    pairMotors(11.51,.84,9.91,1.51,ash)
    pairMotors(1.43,.08,12.55,1.49,hull)
    cannons(4.47,-.87,-14.36,.44,5.25)
    cannons(4.47,-1.69,-13.64,.31,4.79)
  }
  function rival() {
    const large=kind==='gunship', heavy=kind==='bomber', swift=kind==='interceptor'
    const width=large?12.66:heavy?8.86:swift?6.76:7.62
    const length=large?12:heavy?8.1:swift?6.7:7.71
    const fang=swift?-.91:heavy?-.14:large?-.43:-.68
    const scale=length/8
    // Directorate ships are armored around a split ventral keel. An open
    // channel runs past the red optics into two inward-facing scythe tips.
    f.place([0,0,0],[0,0,0],()=>{
      f.loft([[-6.2,0,-.71,.64,.84],[-3.88,0,-.21,2.51,1.62],[-.32,0,.07,3.76,2.64],[4.41,0,.25,3.17,2.46],[6.59,0,.1,2.44,1.48]],iron,enemyShell,graphite,.49,hull)
      f.loft([[-4.83,0,.02,.76,.32],[-1.17,0,.96,2.04,1.73],[1.37,0,1.19,1.81,1.28],[3.17,0,1.02,.83,.81]],glass(0x7d061b),glass(0x6b0414),black,.51)
      f.loft([[-4.9,0,.034,.73,.16],[-1.66,0,1.16,.72,1.27],[3.01,0,1.45,.58,1.17],[5.63,0,.78,.37,.51]],iron,black,under,.43)
      f.mirror(()=>{
        f.plate([[.43,-1.34],[2.1,-2.32],[4.38,-1.28],[6.21,1.63],[4.68,4.65],[.62,5.87]],.06,1.17,iron,graphite,.14)
        f.plate([[1.01,.16],[3.63,-.41],[5.87,1.6],[4.69,3.39],[1.78,3.77]],.63,.62,blade,enemyShell,.12)
        f.loft([[-5.8,1.03,-.54,.19,.21],[-2.53,1.59,.15,.95,1.49],[1.13,1.49,1.04,1.52,2.33],[3.81,1.36,1.36,1.01,1.44],[6.46,.96,1.26,.43,.57]],blade,iron,black,.44,enemyShell)
        f.loft([[-3.87,.85,.33,.17,.27],[-1.55,1.04,1.11,.21,.45],[1.64,1.03,1.24,.31,.44]],ruby,ruby,enemyShell)
        const z=fang*8
        const elbow=swift?7.92:7.23
        f.plate([[elbow,z],[8.16,z+.49],[7.68,1.8],[5.47,5.34],[3.31,4.67],[4.24,1.76],[6.12,-.61]],-.03,.79,blade,black,.07)
        f.plate([[elbow-.19,z-.56],[elbow+.43,z+.6],[6.99,1.3],[5.12,3.72],[5.62,.43]],.43,.43,iron,hull,.036)
        f.plate([[elbow-.25,z-.37],[elbow-.08,z+.33],[6.08,.29],[5.62,.76]],.66,.11,ruby,enemyShell)
        f.loft([[-1.94,5.62,-.42,.64,.97],[.08,5.74,.11,1.61,2.03],[3.26,5.11,.57,2.03,2.5],[5.26,4.58,.73,1.03,1.56]],iron,enemyShell,black,.36,blade)
        f.place([5.42,.52,2.31],[0,.11,swift?-.96:heavy?-.18:-.47],()=>{
          f.fin([[-.4,-1.04],[2.34,-1.58],[4.23,2.16],[1.47,1.36],[-.22,1.67]],0,.53,enemyShell,graphite)
          f.fin([[.37,-.78],[2.06,-1.28],[3.42,1.49],[1.33,.93]],0,.56,iron,hull)
          f.fin([[2.46,-1.16],[2.62,-1.06],[4.14,2.04],[3.87,1.91]],0,.62,ruby,blade)
        })
        if(!swift){
          f.place([5.73,-.32,1.47],[0,.18,.16],()=>{
            f.fin([[-.17,-1.04],[-1.93,-1.43],[-3.11,1.71],[.31,1.27]],0,.48,iron,blade)
          })
        }
        if(heavy||large){
          f.loft([[-5.28,3.42,-.16,1.26,1.54],[-3.57,3.44,-.24,2.74,3.19],[2.68,3.34,-.17,3.44,3.64],[5.93,3.12,.04,2.77,2.46]],enemyShell,hull,graphite,.29,blade)
          for(let j=0;j<3;j++){
            const y=.59-j*.79
            f.lathe(3.4,y,[[-5.31,.47],[-4.57,.58]],black,8)
            f.lathe(3.4,y,[[-5.42,.29],[-5.08,.38]],ruby,8)
          }
          if(mid) {
            vent(3.46,1.67,1.68,1.83,1.88,6)
            turret(3.46,1.27,-1.82,.86,heavy)
          }
        }
        if(large){
          f.loft([[-7.03,2.28,-.81,.29,.61],[-5.32,2.44,-1.06,1.5,2.45],[1.4,2.43,-1.16,2.12,2.86],[4.84,2.38,-.92,1.52,1.29]],blade,enemyShell,black)
          turret(5.78,1.33,1.38,.68,true)
          f.lathe(3.32,3.94,[[1.07,1.09],[1.69,.92],[2.16,.66],[2.3,.33]],[black,ruby,hull,ruby],10,true)
        }
        if(mid) {
          for(let i=0;i<5;i++){
            f.deck(2.47+i*.26,.97,2.23+i*.29,.234,.11,.43,ruby,black,0)
          }
          f.pipe([1.61,1.59,1.1],[1.13,1.17,6.17],.08,titanium)
          f.pipe([2.14,1.34,.47],[1.39,.76,4.79],.071,copper)
        }
      })
    },[width/8,scale,scale])
    const mx=width/8
    if(heavy||large)pairMotors(3.14*mx,.13,6.88*scale,1.4*scale,enemyShell)
    if(swift||large)pairMotors(4.54*mx,.59,5.99*scale,1.03*scale,iron)
    motor(0,.08,7.26*scale,(swift?1.57:1.36)*scale,enemyShell)
    cannons(5.53*mx,-.41,-4.1*scale,.21*scale,3.5*scale)
    if (large)cannons(2.31*mx,-.83*scale,-7.94*scale,.39*scale,3.23*scale)
  }


  // Distant silhouettes. At <40 pixels the paint break, planform, red sensor
  // strip and engine spacing carry more information than bevels and fittings.
  function distant(){
    const large=kind==='gunship', heavy=kind==='bomber', swift=kind==='interceptor'
    const w=large?14.7:heavy?9.8:swift?7.9:8.6
    const d=large?12.4:heavy?8:swift?6.92:7.99
    const h=large?3:heavy?1.78:1.05
    const b=(large?.32:heavy?.28:.181)*w
    const tip=b*(large?.63:heavy?.37:.08)
    const color=side?blade:red
    const flank=side?enemyShell:hull
    function keel(x:number,y:number,z:number,span:number,breadth:number,rise:number,roof:number) {
      const up:Point=[x,y+rise,z],down:Point=[x,y-rise,z]
      const nose:Point=[x,y,z-span],tail:Point=[x,y,z+span]
      const left:Point=[x-breadth,y,z+.3*span],right:Point=[x+breadth,y,z+.3*span]
      f.face([nose,left,up],roof)
      f.face([nose,right,up],roof)
      f.face([left,up,tail],flank)
      f.face([right,up,tail],flank)
      f.face([nose,left,down],flank,[0,-1,0]);f.face([nose,right,down],flank,[0,-1,0])
      f.face([left,down,tail],under,[0,-1,0]);f.face([right,down,tail],under,[0,-1,0])
    }
    f.plate([[-tip,-d],[tip,-d],[b,-d*.34],[b,d*.61],[b*.63,d*.89],[-b*.63,d*.89],[-b,d*.61],[-b,-d*.34]],0,h*1.08,primary,flank)
    keel(0,h*.55,-d*.27,d*.53,b*.71,h*.95,side?enemyShell:graphite)
    f.mirror(()=>{
      if(side){
        const z=swift?-d:heavy?-.21*d:-d*.68
        f.plate([[.05*w,-.37*d],[w*.83,-.18*d],[.78*w,d*.45],[.39*w,d*.71],[.04*w,d*.55]],.1,h*.67,enemyShell,iron)
        f.plate([[.98*w,z],[w,z+.91],[.86*w,.25*d],[.59*w,.59*d],[.51*w,.31*d]],.02,h*.91,iron,blade)
        f.face([[.98*w,h*.49,z],[.83*w,h*.49,d*.13],[.66*w,h*.49,d*.22]],ruby)
        keel(.20*w,.81*h,.02*d,d*.65,w*.11,h,blade)
        f.fin([[-.21*h,.19*d],[2.8*h,.14*d],[3.24*h,d*.51],[.09*h,.36*d]],w*.62,h*.29,iron,enemyShell)
        if(heavy||large)f.plate([[.24*w,-.62*d],[.56*w,-.58*d],[.63*w,.48*d],[.38*w,.71*d]],0,h*1.8,blade,iron)
      }else{
        const z=(swift?.87:large?.64:.48)*d
        f.plate([[.08*w,-.44*d],[.45*w,-.32*d],[w,z-.67*h],[w*.98,z+.73*h],[w*.10,.6*d]],0,.42*h,pearl,hull)
        f.face([[.58*w,.23*h,-.32*d+.246*(z-.67*h+.32*d)],[.69*w,.23*h,-.32*d+.44*(z-.67*h+.32*d)],[.82*w,.23*h,z],[.71*w,.23*h,z]],color)
        f.plate([[.25*w,-.21*d],[.44*w,-.27*d],[.43*w,.61*d],[.24*w,.74*d]],h*.32,h*1.34,ash,graphite)
        f.fin([[.13*h,.15*d],[2.6*h,.49*d],[2.3*h,.64*d],[.07*h,.5*d]],w*(heavy||large?.89:.342),.21*h,primary,flank)
        if(heavy||large) f.plate([[.43*w,-.59*d],[.68*w,-.58*d],[.71*w,.51*d],[.5*w,.69*d]],-.33*h,h*1.61,primary,flank)
      }
      f.plate([[.4*w,-d*.72],[.43*w,-d*.72],[.51*w,.26*d],[.36*w,.22*d]],0,h*.36,graphite,black)
    })
    function farJet(x:number,y:number,z:number,r:number){
      f.plate([[x-r*.77,z-2.7*r],[x+r*.77,z-2.7*r],[x+r,z],[x-r,z]],y,1.64*r,flank,graphite)
      f.face([[x-r*.8,y-r*.65,z+.08],[x+r*.8,y-r*.65,z+.08],[x+r*.8,y+r*.65,z+.08],[x-r*.8,y+r*.65,z+.08]],hot,[0,0,1])
      jets.push([x,y,z+.15,r])
    }
    if(!side||heavy||large) {
      const x=side?.39*w:swift?2.46:heavy?4:large?7.51:2.26
      const z=side?.89*d:large?12.32:heavy?8:swift?5.72:6.41
      for(const s of [-1,1])farJet(s*x,.3*h,z,large?2:heavy?1.47:1.12)
    }
    if(side)farJet(0,.08,.92*d,large?2:1.31)
    if(large||swift||heavy)for(const s of [-1,1])farJet(s*(large?.76:side?.56:.13)*w,0,d*.79,h*.62)
    guns.push([-.4*w,0,-.71*d],[.4*w,0,-.71*d])
  }

  if(!mid)distant()
  else if(side)rival()
  else if(kind==='strike')strike()
  else if(kind==='interceptor')interceptor()
  else if(kind==='bomber')bomber()
  else gunship()
  return {mesh:f.compile(),jets,guns}
}
