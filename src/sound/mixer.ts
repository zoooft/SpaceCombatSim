import { asset } from "../assets"
import { Vector3 } from 'three'
import { clamp } from '../game/data'
import type { SoundCue } from '../game/actors'
import type { Battle } from '../game/battle'
import type { Settings } from '../game/profile'
import { radio, type Callout } from './radio'
import { nacelle, tones } from './synthesis'

type Library='armory'|'detonations'|'control'
type Track='overture'|'sortie'|'siege'|'return'
type Soundbank=ReturnType<typeof tones>
type Voice=keyof Soundbank
type Playback={source:AudioBufferSourceNode,gain:GainNode}
const path=(name:string)=>asset('audio/'+name+'.mp3')
const center=new Vector3()

const urgent=new Set<Callout>(['jump','corvette','victory','clear','lost','oneLeft','trench','exposed','core','breach','pinned'])
const interrupt=new Set<Callout>(['jump','corvette','victory','clear','lost','oneLeft','trench','exposed','core'])
const idle=new Set<Callout>(['rival','ace','bombers'])
const UI=new Set<SoundCue>(['acquired','lock','alert','warning','hurt','shield','hit','fleet','repair','detonate','warp','deployed'])

/** Score, effects, radio and engines have separate gains. There are no
 * autoplay requests until a real gesture creates and unlocks this graph. */
export class Mixer {
  private ctx?:AudioContext
  private master!:GainNode
  private music!:GainNode
  private effects!:GainNode
  private voice!:GainNode
  private engine?:ReturnType<typeof nacelle>
  private bank?:Soundbank
  private clips:Partial<Record<Library,AudioBuffer>>={}
  private track:Track='overture'
  private variation=0
  private playing?:Playback
  private radio?:Playback
  private current=''
  private version=0
  private status:'idle'|'ready'|'unavailable'='idle'
  private last:Record<string,number>=Object.create(null)
  private loading?:Promise<void>
  private hidden=false
  private paused=false
  private currentlySpeaking=false
  private active=0
  private playCount=0
  private lastLine?:Callout
  private corePending?:'exposed'|'core'
  private intercom=0
  private elapsed=0
  caption=''
  seconds=0
  constructor(readonly settings:Settings){}
  get info(){
    return {status:this.status,state:this.ctx?.state||'idle',music:this.current,clips:Object.keys(this.clips),
      playing:this.active,total:this.playCount,line:this.seconds>0?this.lastLine:null,muted:this.settings.muted}
  }
  get ready(){return this.loading}
  unlock(){
    if(this.status==='unavailable')return
    if(this.ctx) {
      if(this.ctx.state==='suspended'&&!this.hidden&&!this.paused)void this.ctx.resume()
      return
    }
    try{
      const ctx=this.ctx=new AudioContext({latencyHint:'interactive'})
      const limiter=new DynamicsCompressorNode(ctx,{threshold:-12,ratio:6,knee:13,attack:.005,release:.165})
      this.master=new GainNode(ctx,{gain:0})
      this.voice=new GainNode(ctx)
      this.music=new GainNode(ctx)
      this.effects=new GainNode(ctx)
      this.master.connect(limiter).connect(ctx.destination)
      this.voice.connect(this.master)
      this.music.connect(this.master)
      this.effects.connect(this.master)
      this.engine=nacelle(ctx,this.effects)
      this.bank=tones(ctx)
      this.settingsChanged()
      void ctx.resume()
      this.loading=this.loadSamples()
      void this.startScore()
    }catch{
      this.status='unavailable'
    }
  }
  private async loadSamples(){
    const names:Library[]=['armory','detonations','control']
    try{
      await Promise.all(names.map(async key=>{
        this.clips[key]=await this.decode(key)
        if(key==='control'&&this.seconds>.5&&this.lastLine&&!this.radio)this.transmit(this.lastLine)
      }))
      this.status='ready'
    }catch{
      // Synthesized effects and text remain functional without decoded media.
      this.status='unavailable'
    }
  }
  private async decode(key:string) {
    const res=await fetch(path(key))
    if(!res.ok)throw Error('Missing audio asset '+key)
    return this.ctx!.decodeAudioData(await res.arrayBuffer())
  }
  settingsChanged(){
    if(!this.ctx||!this.master)return
    const s=this.settings
    const t=this.ctx.currentTime
    const on=!s.muted
    this.master.gain.setTargetAtTime(on?s.volume:0,t,.019)
    this.voice.gain.setTargetAtTime(s.radio*1.19,t,.038)
    this.duck(!!(this.seconds>0&&s.radio>0))
  }
  private duck(speaking:boolean){
    if(!this.ctx||!this.music)return
    const time=this.ctx.currentTime
    this.currentlySpeaking=speaking
    const tau=speaking?.04:.23
    this.music.gain.setTargetAtTime(this.settings.music*(speaking?.41:.95),time,tau)
    this.effects.gain.setTargetAtTime(speaking?.55:.86,time,tau)
  }
  hold(paused:boolean,hidden=document.hidden){
    this.paused=paused;this.hidden=hidden
    if(!this.ctx)return
    if(paused||hidden)void this.ctx.suspend()
    else void this.ctx.resume()
  }
  score(key:Track,variation=0){
    if(key===this.track&&variation===this.variation)return
    this.track=key
    this.variation=variation
    if(this.ctx)void this.startScore()
  }
  private fade(v?:Playback,duration=.75) {
    if(!v||!this.ctx)return
    const now=this.ctx.currentTime
    const g=v.gain.gain
    g.cancelScheduledValues(now)
    g.setValueAtTime(g.value,now)
    g.linearRampToValueAtTime(0,now+duration)
    v.source.stop(now+duration+.012)
  }
  private async startScore(){
    const ctx=this.ctx!
    const key=this.track
    const serial=++this.version
    this.fade(this.playing)
    this.playing=undefined
    try{
      const buffer=await this.decode(key)
      if(serial!==this.version)return
      const returning=key==='return'
      const source=new AudioBufferSourceNode(ctx,{buffer,loop:!returning})
      if(!returning) {
        // Blend a short tail into the head of each locally decoded score.
        // Reenter after the overlap for a continuous sample boundary.
        const overlap=Math.floor(buffer.sampleRate*.73)
        const skip=Math.floor(buffer.sampleRate*.13)
        for(let c=0;c<buffer.numberOfChannels;c++){
          const raw=buffer.getChannelData(c)
          for(let i=0;i<overlap;i++){
            const j=raw.length-skip-overlap+i
            const k=i/overlap
            raw[j]=raw[j]*(1-k)+raw[i]*k
          }
        }
        source.loopStart=overlap/buffer.sampleRate
        source.loopEnd=buffer.duration-skip/buffer.sampleRate
      }
      const gain=new GainNode(ctx,{gain:0})
      source.connect(gain).connect(this.music)
      const volume=key==='sortie'?1.7:key==='siege'?1.35:key==='overture'?.81:.93
      const now=ctx.currentTime
      gain.gain.setValueAtTime(0,now)
      gain.gain.linearRampToValueAtTime(volume,now+(returning?.04:.82))
      this.current=key
      this.playing={source,gain}
      source.start(now,this.variation)
      source.onended=()=>{
        gain.disconnect()
        if(returning&&serial===this.version)this.score('overture')
      }
    }catch{
      if(serial===this.version)this.current=''
    }
  }
  call(key:Callout) {
    if(this.intercom>0&&idle.has(key))return
    if(this.seconds>0){
      if(!urgent.has(key))return
      if(this.lastLine&&urgent.has(this.lastLine)&&!interrupt.has(key))return
      // The last drive can open the core on the very same hit. Preserve
      // the engine report and the tail of a mission briefing, then check
      // that the reactor still exists before issuing an attack order.
      if((key==='core'||key==='exposed')&&(this.lastLine==='pinned'||this.seconds<=1.1)){
        this.corePending=key
        return
      }
    }
    this.clearRadio()
    this.lastLine=key
    const [,length,text]=radio[key]
    this.caption=text
    this.seconds=length
    this.intercom=length+3.5
    this.elapsed=0
    if(this.ctx&&this.clips.control)this.transmit(key)
  }
  private transmit(key:Callout) {
    const spoken=this.clips.control!
    const [start,length]=radio[key]
    if(this.elapsed<.15)this.tone('open',.86)
    this.radio=this.play(spoken,.96,0,1,start+this.elapsed,length-this.elapsed,this.voice)
    this.duck(this.settings.radio>0)
  }
  clearRadio(){
    this.corePending=undefined
    this.fade(this.radio,.051)
    this.radio=undefined
    this.seconds=this.intercom=0
    this.caption=''
    if(this.currentlySpeaking)this.duck(false)
  }
  tick(b:Battle|undefined,dt:number) {
    if(this.paused||this.hidden)return
    this.intercom-=dt
    if(this.seconds>0){
      this.elapsed+=dt
      this.seconds-=dt
      if(this.seconds<=0){
        this.caption=''
        if(this.currentlySpeaking)this.duck(false)
        if(this.corePending){
          const next=this.corePending
          this.corePending=undefined
          if(b?.phase==='combat'&&b.caps.some(c=>c.team&&c.active&&c.coreOpen))this.call(next)
        }
      }
    }
    const p=b?.player
    if(!p||!b?.controlsEnabled)this.engine?.(-1,1,false)
    else this.engine?.(p.v.length()/p.spec.speed,p.kind==='gunship'?1.42:p.kind==='bomber'?1.23:p.kind==='strike'?1:.86,p.boosting)
  }
  private play(buffer:AudioBuffer,level:number,pan=0,rate=1,start=0,duration=buffer.duration,bus=this.effects){
    const c=this.ctx!
    const source=new AudioBufferSourceNode(c,{buffer,playbackRate:rate})
    const gain=new GainNode(c,{gain:0})
    const t=c.currentTime
    const end=t+duration/rate
    gain.gain.setValueAtTime(0,t)
    gain.gain.linearRampToValueAtTime(level,t+.002)
    gain.gain.setValueAtTime(level,end-Math.min(.043,.23*duration/rate))
    gain.gain.linearRampToValueAtTime(0,end)
    if(Math.abs(pan)>.04)source.connect(new StereoPannerNode(c,{pan:clamp(pan,-1,1)})).connect(gain)
    else source.connect(gain)
    gain.connect(bus)
    this.active++
    this.playCount++
    source.onended=()=>{
      source.disconnect()
      gain.disconnect()
      this.active--
    }
    source.start(t,start,duration)
    return {source,gain}
  }
  private tone(voice:Voice,level=1,pan=0,rate=1) {
    if(!this.bank||this.settings.muted)return
    this.play(this.bank[voice],level,pan,rate)
  }
  ui(key:'click'|'accept'|'deny'='click'){
    if(!this.ctx||!this.permit('ui',.04))return
    this.tone(key,.69)
  }
  private permit(key:string,dt:number){
    const now=this.ctx!.currentTime
    if(now-(this.last[key]??-10)<dt)return false
    this.last[key]=now
    return true
  }

  /** Critical cockpit feedback has a separate budget from distant combat.
   * Distance falloff and pan use the pilot's local axes. */
  cue(key:SoundCue,b?:Battle,at?:Vector3) {
    if(!this.ctx||!this.bank||this.settings.muted||this.paused||this.hidden)return
    const important=UI.has(key)
    if(this.active>(important?66:at?29:44))return
    let pan=0
    let volume=1
    if(at&&b) {
      const p=b.player
      center.subVectors(at,p.p)
      const distance=center.length()
      const range=key==='detonate'||key==='beam'||key==='rupture'?890:key==='explosion'?426:175
      if(distance>range*3.46)return
      pan=.85*center.dot(p.right)/Math.max(1,distance)
      volume=clamp((1-distance/(range*3.46))/(1+distance/range*.73),0,1)
    }
    const gap=key==='hit'?.047:key==='shield'||key==='hurt'?.097:key==='warning'?.072:key==='acquired'?.29:key==='lock'?.123:key==='plink'?.164:at?.066:.026
    if(!this.permit(at?'world'+key:key,gap))return
    const shift=.967+Math.random()*.067
    const sample=(name:'armory'|'detonations',offset:number,length:number,gain:number,speed:number)=>{
      const clip=this.clips[name]
      if(clip)this.play(clip,gain*volume,pan,speed*shift,offset,length)
    }
    const tone=(id:Voice,level=1,speed=1)=>this.tone(id,level*volume,pan,speed)
    switch(key){
      case 'interceptor':
        sample('armory',0,.264,at?.089:.21,1.42)
        tone('echo',at?.18:.62,1.39*shift)
        break
      case 'strike':
        sample('armory',0,.374,at?.13:.24,.94)
        tone('cannon',at?.18:.465,1.63*shift)
        break
      case 'bomber':
        sample('armory',1.994,.636,at?.16:.30,.92)
        tone('cannon',at?.18:.63,.83*shift)
        break
      case 'gunship':
        sample('armory',1.992,.626,at?.13:.285,1.25)
        tone('lance',at?.17:.55,.86*shift)
        break
      case 'turret':tone('echo',.42,1.1*shift);break
      case 'ion':
        tone('lance',.82,1.69)
        sample('armory',1.991,.63,.31,1.22)
        break
      case 'missile':
        tone('harpoon',at?.32:.93,shift)
        sample('detonations',0,.49,at?.14:.33,1.31)
        break
      case 'explosion':
        sample('detonations',0,.53,.73,shift*.89)
        tone('rupture',.39,1.32*shift)
        break
      case 'detonate':
        sample('detonations',11.08,4.72,.95,.957)
        tone('rupture',.91,.74)
        break
      case 'rupture':
        sample('detonations',2.977,1.94,.89,.92)
        tone('rupture',.9,shift)
        break
      case 'warp':sample('detonations',6.83,3.64,1,.88);break
      case 'beam':tone('beam',1);sample('armory',2,.614,.33,.54);break
      case 'hit':tone('hit',.91,shift);break
      case 'plink':sample('armory',7.995,.611,.32,1.33);break
      case 'hurt':
        sample('armory',7.987,.649,.63,.78)
        tone('damage',.95,shift)
        break
      case 'shield':
        sample('armory',7.99,.54,.39,1.17)
        tone('shield',.92,shift)
        break
      case 'slide':tone('drift',1.03,.95);break
      case 'evade':
        sample('armory',7.97,.661,.5,1.34)
        tone('evade')
        break
      case 'deployed':sample('armory',9.994,3.74,.62,1.04);break
      case 'boost':sample('armory',10.61,1.98,.55,1.26);tone('damage',.5,.7);break
      case 'lock':tone('lock',.74);break
      case 'acquired':tone('locked',.95);break
      case 'alert':tone('threat',.69,.92+(b?.flight.warning||0)*.34);break
      case 'warning':tone('warning',.94,1.13-clamp(b?.flight.eta||0,0,2)*.16);break
      case 'fleet':tone('fleet');break
      case 'repair':tone('repair');break
      case 'ace':tone('accept',1,.88);break
    }
  }
}

