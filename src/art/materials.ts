import {
  CanvasTexture,
  RepeatWrapping,
  LinearMipmapLinearFilter,
  ShaderMaterial,
  Vector3,
  DoubleSide,
  AdditiveBlending,
} from 'three'
import { random } from '../game/data'

// A single persistent atlas for all polycarbonate, ceramic and titanium surfaces.
// Red carries paint variations, green controls wear and blue is the clear coat.
function millPanels() {
  const size = 1024
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const c = canvas.getContext('2d', { alpha: false })!
  const rng = random(1023)
  c.fillStyle = '#b45558'
  c.fillRect(0, 0, size, size)
  function mark(x: number, y: number, w: number, h: number, fill: string) {
    c.fillStyle = fill
    c.fillRect(x, y, w, h)
  }
  function panel(x: number, y: number, w: number, h: number) {
    if ((w > 220 || h > 330) && (w > 280 || h > 370 || rng() < 0.83)) {
      const horizontal = h > w * 1.2
      const n = Math.floor(((horizontal ? h : w) * (0.24 + rng() * 0.5)) / 8) * 8
      panel(x, y, horizontal ? w : n, horizontal ? n : h)
      panel(
        x + (horizontal ? 0 : n),
        y + (horizontal ? n : 0),
        horizontal ? w : w - n,
        horizontal ? h - n : h,
      )
      return
    }
    const inset = 1.25
    const bevel = Math.floor(Math.min(w, h) * rng() * 0.17)
    c.beginPath()
    c.moveTo(x + inset, y + inset)
    c.lineTo(x + w - bevel - inset, y + inset)
    c.lineTo(x + w - inset, y + inset + bevel)
    c.lineTo(x + w - inset, y + h - inset)
    c.lineTo(x + inset, y + h - inset)
    c.closePath()
    c.fillStyle = `rgb(${167 + rng() * 35},${27 + rng() * 15},${62 + rng() * 148})`
    c.fill()
    c.lineWidth = 1.05
    c.strokeStyle = '#2c241e'
    c.stroke()
    mark(x + 2, y + 1.8, w - bevel - 5, 1.1, '#f199c1')
    mark(x + 1.8, y + 2, 1.15, h - 4, '#e69a90')
    if (w > 70 && h > 70) {
      for (const a of [x + 6, x + w - 7]) {
        for (const b of [y + bevel + 6, y + h - 7]) {
          mark(a, b, 2.6, 2.6, '#3f2516')
          mark(a, b + 2, 2.6, 0.9, '#e78b8a')
        }
      }
      if (rng() < 0.3) {
        for (let i = 0; i < 4; i++) mark(x + w * 0.32, y + h * 0.74 + i * 3.8, w * 0.37, 2, '#431b23')
      }
      if (rng() < 0.32) {
        mark(x + 12, y + 7, 14, 4, '#5a2d45')
        mark(x + 12, y + 12, 22, 1, '#702b2c')
        mark(x + 12, y + 15, 18, 1, '#702b2c')
      }
    }
    if (w > 132 && h > 128 && rng() < 0.45) {
      // A recess with diagnostic labels and fasteners.
      mark(x + w - 48, y + h - 66, 34, 48, '#563439')
      mark(x + w - 46, y + h - 64, 30, 44, '#a92973')
      mark(x + w - 43, y + h - 57, 9, 3, '#512f47')
      mark(x + w - 43, y + h - 53, 19, 1, '#512f47')
    }
  }
  panel(0, 0, size, size)
  for (let i = 0; i < 1800; i++) {
    c.fillStyle = rng() < 0.67 ? 'rgba(15,9,8,.065)' : 'rgba(245,199,255,.18)'
    c.fillRect(rng() * size, rng() * size, rng() * 2 + 0.24, rng() ** 3 * 45 + 0.36)
  }
  const pixels = c.getImageData(0, 0, size, size)
  for (let i = 0; i < pixels.data.length; i += 4) {
    const dirt = rng() - 0.5
    pixels.data[i] += dirt * 22
    pixels.data[i + 1] += dirt * 24
    pixels.data[i + 2] += dirt * 72
  }
  c.putImageData(pixels, 0, 0)
  const texture = new CanvasTexture(canvas)
  texture.anisotropy = 4
  texture.minFilter = LinearMipmapLinearFilter
  texture.wrapS = texture.wrapT = RepeatWrapping
  return texture
}

const vertexHull = /* glsl */ `
  attribute vec4 paint;
  #ifdef DETAIL
    attribute vec2 coatUV;
    varying vec2 vCoat;
  #endif
  varying vec4 vPaint;
  varying vec3 vNormal;
  varying vec3 vView;
  varying vec2 vUv;
  varying float vDistance;
  void main() {
    vec4 pos=vec4(position,1.);
    vec3 norm=normal;
    #ifdef USE_INSTANCING
      pos=instanceMatrix*pos;
      norm=mat3(instanceMatrix)*norm;
    #endif
    vec4 world=modelMatrix*pos;
    vView=cameraPosition-world.xyz;
    vNormal=normalize(mat3(modelMatrix)*norm);
    vUv=uv;
    vPaint=paint;
    #ifdef DETAIL
      vCoat=coatUV;
    #endif
    #ifdef USE_INSTANCING_COLOR
      vPaint.rgb *= instanceColor;
    #endif
    vec4 clip=projectionMatrix * viewMatrix * world;
    vDistance=clip.w;
    gl_Position=clip;
  }
`

const fragmentHull = /* glsl */ `
  uniform sampler2D plating;
  #ifdef DETAIL
    uniform sampler2D occlusion;
    varying vec2 vCoat;
  #endif
  uniform vec3 sun;
  uniform vec3 key;
  uniform vec3 fill;
  uniform vec3 rim;
  uniform vec3 fog;
  uniform float time;
  uniform float damage;
  uniform float power;
  uniform float exposure;
  varying vec4 vPaint;
  varying vec3 vNormal;
  varying vec3 vView;
  varying vec2 vUv;
  varying float vDistance;
  float sat(float x) {return clamp(x,0.,1.);}
  void main(){
    float mode=floor(vPaint.a*255.+.5);
    vec3 V=normalize(vView);
    vec3 N=normalize(vNormal);
    vec3 H=normalize(V+sun);
    vec3 R=reflect(-V,N);
    float incidence=dot(N,sun);
    float keyLight=pow(sat(incidence),.72);
    float skyLight=.48+.52*N.y;
    float fresnel=pow(1.-sat(dot(N,V)),3.8);
    float reverse=sat(dot(-sun,N));
    float gloss=sat(dot(N,H));
    vec3 albedo=vPaint.rgb;
    vec3 tech=texture2D(plating,vUv).rgb;
    float panel=tech.r*1.43;
    float glossiness=tech.b;
    float metal=step(.5,mode)*(1.-step(1.5,mode));
    float painted=1.-step(.5,mode);
    float coat=smoothstep(.22,.55,tech.g);
    float detail=(painted+.68*metal);
    float ao=1.;
    #ifdef DETAIL
      ao=texture2D(occlusion,vCoat).r;
      ao=smoothstep(.20,.99,ao)*.88+.12;
      vec3 fine=texture2D(plating,vUv*3.7+vec2(.37,.16)).rgb;
      panel=clamp(panel*1.52-.61,.13,1.4)*(.72+.36*fine.r);
      glossiness*=.6+.8*fine.b;
      coat+=.21*smoothstep(.34,.48,fine.g);
    #endif
    albedo*=mix(1.,panel,detail);
    vec3 light=key*(keyLight*.73)+fill*(.23+.21*skyLight)+rim*(.19*reverse);
    vec3 color=albedo*light;
    float spec=.08*pow(gloss,14.)+.35*pow(gloss,86.);
    color+=key*(spec*(.34+glossiness*.85+.35*metal));
    color+=mix(rim,key,keyLight)*fresnel*(.18+.27*skyLight);
    color+=rim*(pow(sat(dot(N,normalize(V-sun))),48.)*.22);
    color+=mix(rim,key,keyLight)*coat*detail*(.065+.13*metal);
    if(mode==2.) {
      // Polarized cockpit glass with a reflected limb, horizon and sun.
      float horizon=pow(sat(1.-abs(R.y+.07-R.x*.35)),7.);
      float glint=pow(sat(dot(sun,R)),44.);
      color=albedo*vec3(.66,.72,.84)+rim*(sat(R.y)*.23);
      color+=rim*horizon*(.42+fresnel*.4)+key*glint*1.64;
      color+=key*pow(sat(dot(R,normalize(vec3(.37,.74,-.59)))),13.)*.6;
      color+=mix(rim,key,.4)*fresnel*.58;
    }
    color*=mix(ao,1.,mode==2.?.43:0.);
    if(mode==3.||mode==5.) {
      float k=mode==3.?power*(1.26+.075*sin(13.*time)):1.;
      color=albedo*k;
      if(mode==5.){
        vec2 cell=vUv*vec2(18.,27.);
        vec2 f=fract(cell);
        float row=step(.2,f.x)*step(.11,f.y);
        float mask=fract(123.456*fract(dot(floor(cell),vec2(.6721,.12361))));
        float fade=smoothstep(.54,1.18,max(fwidth(cell.x),fwidth(cell.y)));
        color*=mix(.07+row*step(.28,mask),.49,fade);
      }
    }
    #ifdef BAY
      vec3 p=cameraPosition-vView;
      float x=abs(p.x);
      float r=length(p.xz);
      float ceiling=smoothstep(14.,20.,p.y);
      float pool=1.-smoothstep(5.,21.,r);
      float hot=step(2.5,mode)*(1.-step(3.5,mode));
      color*=mix((.42+.24*pool)*(1.-ceiling*.68),.76+.12*pool,hot);
      color+=vec3(.08,.24,.37)*exp(-abs(16.-x)-abs(p.z+30.)*.4);
      float cold=exp(-abs(7.62-x)*.65)*smoothstep(10.,28.,abs(p.z));
      color+=vec3(.09,.24,.35)*cold*(1.-smoothstep(0.,2.,p.y));
      color+=vec3(.066,.117,.21)*smoothstep(32.,78.,vDistance);
      color+=vec3(.093,.26,.58)*exp(-abs(10.06-r)*1.38)*step(p.y,1.);
    #endif
    color=mix(color*exposure,vec3(.98,.39,.17),damage*.68);
    float haze=smoothstep(175.,4200.,vDistance)*.78;
    gl_FragColor=vec4(mix(color,fog,haze),1.);
  }
`

// Simplified flight material for small projected geometry. Lighting is
// evaluated per vertex, with one plating sample for the large flat panels.
const vertexCruise = /* glsl */ `
  attribute vec4 paint;
  uniform vec3 sun;
  uniform vec3 key;
  uniform vec3 fill;
  uniform vec3 rim;
  uniform vec3 fog;
  uniform float exposure;
  uniform float damage;
  uniform float power;
  varying vec4 tint;
  varying vec2 plate;
  void main(){
    vec4 p=vec4(position,1.);
    vec3 n=normal;
    #ifdef USE_INSTANCING
      p=instanceMatrix*p;
      n=mat3(instanceMatrix)*n;
    #endif
    vec4 world=modelMatrix*p;
    gl_Position=projectionMatrix*viewMatrix*world;
    float mode=floor(paint.a*255.+.5);
    n=normalize(mat3(modelMatrix)*n);
    vec3 glaze=paint.rgb;
    #ifdef USE_INSTANCING_COLOR
      glaze*=instanceColor;
    #endif
    vec3 v=normalize(cameraPosition-world.xyz);
    float sunlit=dot(sun,n);
    float direct=max(sunlit,0.);
    float edge=1.-clamp(dot(n,v),0.,1.);
    float lobe=max(dot(normalize(v+sun),n),0.);
    lobe=lobe*lobe; lobe=lobe*lobe; lobe=lobe*lobe;
    vec3 light=key*(.76*direct)+fill*(.34+.105*n.y)+rim*(.21*max(-sunlit,0.));
    vec3 color=glaze*light+key*(.091*lobe*lobe+.16*lobe*lobe*lobe*lobe);
    color+=mix(rim,key,direct)*edge*edge*edge*.33;
    if(mode==2.)color=glaze*.64+rim*(.14+.51*edge*edge);
    if(mode==3.)color=glaze*power;
    if(mode==5.)color=glaze*.69;
    vec3 finalColor=mix(color*exposure,vec3(.98,.39,.17),damage*.68);
    tint=vec4(mix(finalColor,fog,smoothstep(125.,3900.,gl_Position.w)*.79),mode<1.5?1.:0.);
    plate=uv;
  }
`
const fragmentCruise = /* glsl */ `
  uniform sampler2D plating;
  varying vec4 tint;
  varying vec2 plate;
  void main(){
    vec2 metal=texture2D(plating,plate).rg;
    float panel=clamp(metal.x*1.86-.33,.27,1.43);
    gl_FragColor=vec4(tint.rgb*mix(1.,panel,tint.a),1.);
  }
`

export class PaintShop {
  private env = {
    plating: { value: millPanels() },
    sun: { value: new Vector3(-0.57, 0.82, 0.33).normalize() },
    key: { value: new Vector3(1, 0.97, 0.87) },
    fill: { value: new Vector3(0.53, 0.72, 1.07) },
    rim: { value: new Vector3(0.33, 0.76, 1.2) },
    fog: { value: new Vector3(0.12, 0.22, 0.38) },
    time: { value: 0 },
    exposure: { value: 1 },
  }
  // Smaller than a targeting diamond, panel textures alias and the specular
  // term is unstable. Preserve directional lighting, paint, and emissive tips.
  readonly marking = new ShaderMaterial({
    name: 'Distant markings',
    uniforms: this.env,
    vertexShader: /* glsl */ `
      attribute vec4 paint;
      uniform vec3 sun;
      uniform vec3 key;
      uniform vec3 fill;
      uniform vec3 fog;
      varying vec3 shade;
      void main(){
        vec4 p=instanceMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*modelViewMatrix*p;
        vec3 n=normalize(mat3(instanceMatrix)*normal);
        vec3 color=paint.rgb;
        #ifdef USE_INSTANCING_COLOR
          color*=instanceColor;
        #endif
        float irradiance=max(dot(n,sun),0.);
        vec3 light=fill*(.45+.13*n.y)+key*(.81*irradiance);
        vec3 surface=color*(paint.a>.01?vec3(1.45):light);
        shade=mix(surface,fog,.78*smoothstep(180.,4300.,gl_Position.w));
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 shade;
      void main(){gl_FragColor=vec4(shade,1.);}
    `,
  })
  readonly cruise = new ShaderMaterial({
    name: 'Cruise armor',
    vertexShader: vertexCruise,
    fragmentShader: fragmentCruise,
    uniforms: { ...this.env, damage: { value: 0 }, power: { value: 1 } },
  })
  readonly hull = this.make(false)
  readonly hero = this.make(true)
  readonly charred = this.make(false)
  constructor() {
    this.charred.uniforms.power.value = 0.08
  }
  useSoftware() {
    this.env.plating.value.anisotropy = 1
  }
  make(detail: boolean) {
    return new ShaderMaterial({
      name: detail ? 'Ceramic armor' : 'Flight armor',
      vertexShader: vertexHull,
      fragmentShader: fragmentHull,
      uniforms: { ...this.env, damage: { value: 0 }, power: { value: 1 }, occlusion: { value: null } },
      defines: detail ? { DETAIL: 1 } : {},
    })
  }
  light(vector: Vector3, key: Vector3, rim: Vector3, fill: Vector3, fog: Vector3, exposure = 1) {
    this.env.sun.value.copy(vector).normalize()
    this.env.key.value.copy(key)
    this.env.rim.value.copy(rim)
    this.env.fill.value.copy(fill)
    this.env.fog.value.copy(fog)
    this.env.exposure.value = exposure
  }
  tick(t: number) {
    this.env.time.value = t
  }
}

export function barrierShader() {
  return new ShaderMaterial({
    name: 'Flux membrane',
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    forceSinglePass: true,
    uniforms: {
      front: { value: 0 },
      tint: { value: new Vector3(0.16, 0.72, 1) },
      strength: { value: 1 },
      time: { value: 0 },
      pulse: { value: 0 },
      impact: { value: new Vector3(0, 1, 0) },
    },
    vertexShader: /* glsl */ `
      varying vec3 local;
      varying vec2 shell;
      varying float edge;
      void main(){
        local=position;
        shell=uv*vec2(-50.26548,50.26548)+vec2(12.56637,-25.13274);
        vec4 p=modelViewMatrix*vec4(position,1.);
        edge=1.-abs(dot(normalize(-p.xyz),normalize(normalMatrix*normal)));
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 local;
      varying vec2 shell;
      varying float edge;
      uniform vec3 tint;
      uniform vec3 impact;
      uniform float strength;
      uniform float time;
      uniform float pulse;
      uniform float front;
      void main(){
        if(front>0.){
          float band=1.-smoothstep(.002,.019,abs(local.y));
          float arc=.5+.5*sin(local.y*96.+sin(shell.x*2.-time*6.)+time*10.);
          float rim=pow(max(0.,edge),6.);
          float layer=.019+.025*arc+.19*pow(arc,8.)*rim+.57*rim+.27*band;
          gl_FragColor=vec4(.69,.34,1.,layer*front);
          return;
        }
        vec2 p=shell;
        vec2 s=vec2(1.,1.732);
        vec2 a=mod(p,s)-s*.5;
        vec2 b=mod(p-s*.5,s)-s*.5;
        vec2 q=abs(dot(a,a)<dot(b,b)?a:b);
        float grid=smoothstep(.447,.49,max(q.x,dot(q,vec2(.5,.866))));
        float d=length(local-impact);
        float ripple=exp(-abs(d-(1.-pulse)*1.42)*17.)*pulse;
        float scan=.5+.5*cos(local.y*93.+time*3.);
        float glow=.017+.20*pow(max(0.,edge),2.5)+.048*grid+.014*scan;
        gl_FragColor=vec4(tint,strength*glow+.56*ripple+pulse*(.28+.46*grid)*exp(-4.1*d));
      }`,
  })
}
