import { random } from '../game/data'

interface Sweep {
  start:number
  end:number
  length:number
  gain:number
  grit?:number
  pitchCurve?:number
  attack?:number
  peak?:number
  delay?:number
  tremolo?:number
  noise?:number
  ring?:number
}

const TAU=2*Math.PI
/** An asymmetrical transient, a swept FM carrier and a band-limited noisy
 * tail. Render short voices once, then simply resample across the stereo bus. */
function synth(ctx:BaseAudioContext,duration:number,...layers:Sweep[]) {
  const buffer=ctx.createBuffer(1,Math.ceil(duration*ctx.sampleRate),ctx.sampleRate)
  const rng=random(144)
  const raw=buffer.getChannelData(0)
  const dt=1/ctx.sampleRate
  for(const layer of layers){
    let p=0,hiss=0,low=0
    const {start,end,length,gain,grit=0,pitchCurve=1.75,attack=.003,peak=2.3,delay=0,tremolo=0,noise=0,ring=.63}=layer
    const offset=Math.floor(delay*ctx.sampleRate)
    for(let j=0;j<Math.min(length*ctx.sampleRate,raw.length-offset);j++) {
      const t=j*dt
      const k=1-t/length
      const f=end+(start-end)*k**pitchCurve
      p+=TAU*dt*f
      hiss+=(rng()*2-1-hiss)*.39
      low+=(hiss-low)*.07
      const sample=Math.sin(p+grit*Math.sin(ring*p)*k)
      const mod=tremolo?.64+.36*Math.cos(TAU*t*tremolo):1
      const env=Math.min(1,t/attack)*k**peak
      raw[offset+j]+=gain*env*(sample*mod+(hiss-low)*noise)
    }
  }
  return buffer
}

export function tones(ctx:BaseAudioContext) {
  return {
    click:synth(ctx,.11,{start:1160,end:410,length:.086,gain:.18,grit:.18,noise:.31}),
    accept:synth(ctx,.18,{start:760,end:1470,length:.127,gain:.14,grit:.26,noise:.25},{start:196,end:48,length:.17,gain:.12}),
    deny:synth(ctx,.28,{start:232,end:127,length:.23,gain:.16,grit:1.4,tremolo:16}),
    lock:synth(ctx,.082,{start:912,end:753,length:.08,gain:.14,grit:.3,peak:1.1}),
    locked:synth(ctx,.209,{start:1820,end:1930,length:.14,gain:.151,peak:1.4,tremolo:15},
      {start:708,end:713,length:.14,gain:.083,peak:1.31}),
    threat:synth(ctx,.13,{start:622,end:426,length:.13,gain:.19,peak:1.15,grit:1.1,ring:2}),
    warning:synth(ctx,.108,{start:1130,end:925,length:.103,gain:.235,peak:.76,grit:.61,ring:2}),
    echo:synth(ctx,.156,{start:1325,end:202,length:.134,gain:.24,peak:1.9,grit:1.55,noise:.31}),
    cannon:synth(ctx,.304,{start:511,end:47,length:.28,gain:.37,grit:.94,noise:.44,pitchCurve:4.8},
      {start:84,end:36,length:.297,gain:.27,attack:.007}),
    lance:synth(ctx,.454,{start:244,end:39,length:.43,gain:.36,grit:2.65,attack:.004,pitchCurve:5,noise:.95},
      {start:1365,end:131,length:.23,gain:.14,grit:3.9,pitchCurve:2.6}),
    harpoon:synth(ctx,.55,{start:417,end:1591,length:.54,gain:.165,noise:1.4,grit:1.62,attack:.095},
      {start:115,end:48,length:.35,gain:.29,pitchCurve:1.3,noise:.8}),
    damage:synth(ctx,.28,{start:65,end:24,length:.27,gain:.55,grit:5.2,noise:1}),
    hit:synth(ctx,.075,{start:2710,end:1570,length:.059,gain:.114,grit:.95,noise:.56}),
    rupture:synth(ctx,.87,{start:116,end:31,length:.83,gain:.61,noise:.44,peak:2.15,pitchCurve:6,grit:2.25}),
    shield:synth(ctx,.41,{start:331,end:131,length:.4,gain:.32,grit:4.81,ring:1.8,tremolo:39,peak:2.42},
      {start:444,end:723,length:.32,gain:.12,grit:1.32,ring:2.08,noise:.27}),
    drift:synth(ctx,.53,{start:697,end:77,length:.5,gain:.118,grit:.77,noise:1.5,attack:.06}),
    evade:synth(ctx,.71,{start:271,end:93,length:.62,gain:.18,grit:2.7,noise:.98,attack:.066,tremolo:23},
      {start:1071,end:264,length:.57,gain:.135,grit:2.76,delay:.077}),
    beam:synth(ctx,1.26,{start:127,end:60,length:1.26,gain:.32,grit:4.1,attack:.055,noise:.32,tremolo:18,peak:1.36},
      {start:1371,end:73,length:.77,gain:.14,grit:5.12,attack:.041,pitchCurve:3.65}),
    repair:synth(ctx,.78,{start:294,end:1016,length:.66,gain:.14,grit:1.13,attack:.087,noise:.23,ring:.5,peak:1.1},
      {start:747,end:2233,length:.73,gain:.093,attack:.062,tremolo:15}),
    fleet:synth(ctx,.98,{start:144,end:770,length:.89,gain:.19,grit:2.4,attack:.048,ring:2,noise:.19,peak:1.24},
      {start:912,end:1742,length:.84,gain:.12,delay:.055,tremolo:19}),
    open:synth(ctx,.132,{start:1618,end:1426,length:.119,gain:.093,grit:3.5,noise:2.48,tremolo:29}),
  }
}

/** Persistent engine layers. Throttle changes only touch AudioParams. */
export function nacelle(ctx:AudioContext,output:AudioNode){
  const rate=ctx.sampleRate
  const length=rate*2
  const noise=ctx.createBuffer(1,length,rate)
  const raw=noise.getChannelData(0)
  const rng=random(7141)
  let low=0
  for(let i=0;i<length;i++){
    low+=(rng()*2-1-low)*.32
    raw[i]=low
  }
  const gain=new GainNode(ctx,{gain:0}),whine=new GainNode(ctx,{gain:.024})
  const turbine=new OscillatorNode(ctx,{type:'triangle',frequency:123})
  const core=new OscillatorNode(ctx,{type:'sine',frequency:48})
  const rumble=new GainNode(ctx,{gain:.21})
  const stream=new AudioBufferSourceNode(ctx,{buffer:noise,loop:true})
  const width=new BiquadFilterNode(ctx,{type:'lowpass',frequency:477,Q:1.62})
  stream.connect(width).connect(gain)
  turbine.connect(whine).connect(gain)
  core.connect(rumble).connect(gain)
  gain.connect(output)
  turbine.start();stream.start();core.start()
  let last=-1,silent=true
  return (speed:number,size:number,boost:boolean)=>{
    if(silent&&speed<0)return
    const t=ctx.currentTime
    if(t-last<.032&&speed>=0)return
    last=t
    silent=speed<0
    if(silent) {
      gain.gain.setTargetAtTime(0,t,.06)
      return
    }
    gain.gain.setTargetAtTime(.072+.094*speed+(boost?.15:0),t,.084)
    width.frequency.setTargetAtTime(410+622*speed+(boost?970:0),t,.094)
    core.frequency.setTargetAtTime((47+speed*27)/size,t,.162)
    turbine.frequency.setTargetAtTime((165+speed*172+(boost?193:0))/size,t,.123)
    whine.gain.setTargetAtTime(.046+.041*speed,t,.086)
  }
}
