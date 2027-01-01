// Riftwing panorama baker. Generates new textures from 3D noise fields on the unit
// sphere. Identical evaluation for the panorama and the fast art direction preview.
// Optional build tool, not needed to play. See scripts/skies.sh.
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <vector>

using namespace std;
using F = float;
const F pi = 3.14159265f;
F sq(F x) { return x * x; }
F saturate(F x) { return min(1.f, max(0.f, x)); }
F rise(F x) { x = saturate(x); return x*x*(3.f-2.f*x); }
F smooth(F a, F b, F x) { return rise((x-a)/(b-a)); }
F mix(F a, F b, F t) { return a+(b-a)*t; }
F bell(F x) { return exp(-sq(x)); }
struct V {
  F x, y, z;
  V(F a=0, F b=0, F c=0) : x(a), y(b), z(c) {}
  V operator + (V v) const { return {x+v.x,y+v.y,z+v.z}; }
  V operator - (V v) const { return {x-v.x,y-v.y,z-v.z}; }
  V operator * (V v) const { return {x*v.x,y*v.y,z*v.z}; }
  V operator * (F a) const { return {x*a,y*a,z*a}; }
  V operator / (F a) const { return {x/a,y/a,z/a}; }
  void operator += (V v) { x+=v.x;y+=v.y;z+=v.z; }
  F dot(V v) const { return v.x*x+v.y*y+v.z*z; }
  V cross(V v) const { return {y*v.z-z*v.y,z*v.x-x*v.z,x*v.y-y*v.x}; }
  F len() const { return sqrt(dot(*this)); }
  V norm() const { return *this/len(); }
};
V mix(V a,V b,F x) { return a+(b-a)*x; }
V gray(F f) { return {f,f,f}; }

F lut[128*128*128];
F hash32(uint32_t a){
  a ^= a>>16; a *= 0x7feb352d; a ^= a>>15; a *= 0x846ca68b; a ^= a>>16;
  return (a & 0xffffff)/16777216.f;
}
inline F at(int x,int y,int z) {return lut[(x&127) + ((y&127)<<7) + ((z&127)<<14)];}
F noise(V p) {
  int x = (int)floor(p.x), y = (int)floor(p.y), z = (int)floor(p.z);
  F u=rise(p.x-x), v=rise(p.y-y), w=rise(p.z-z);
  return mix(mix(mix(at(x,y,z),at(x+1,y,z),u),mix(at(x,y+1,z),at(x+1,y+1,z),u),v),
             mix(mix(at(x,y,z+1),at(x+1,y,z+1),u),mix(at(x,y+1,z+1),at(x+1,y+1,z+1),u),v),w);
}
F fractal(V p,int levels=6,F gain=.55f,F lac=2.03f) {
  F sum=0, amp=.58f;
  for(int i=0;i<levels;i++){
    sum+=amp*noise(p);
    p=V(.8f*p.z+.6f*p.y, .8f*p.y-.6f*p.z, p.x)*lac + V(17.37f,9.21f,4.81f);
    amp*=gain;
  }
  return sum;
}
V warp(V p, int levels=4, F gain=.55f) {
  return {fractal(p,levels,gain),fractal(p+V(12,3,8),levels,gain),fractal(p+V(30,11,7),levels,gain)};
}

int env;
struct Body {
  V c; F r; V light, air;
  Body(V dir,F radius,V sun,V tint):c(dir.norm()),r(radius),light(sun.norm()),air(tint) {}
};
Body earth({.52,-.82,-.26},.91, {.164,.154,-.99},{.15,.52,1.14});
Body titan({-.60,.25,-.88},.56,{.71,.25,-.655},{1.,.44,.18});
Body ice({.42,-.91,-.45},.84, {-.32,.11,-.98},{.20,.68,.85});
Body eclipse({.40,.19,-1},.272,{.36,.22,-1},{1.,.25,.07});
Body luna({.04,.245,-1},.060,{.99,-.16,-.24},{.60,.82,1.});
Body basalt({.62,-.28,-1},.20,{-.8,.53,-.35},{1.,.56,.28});
Body crystal({-.45,.22,-1},.15,{.65,-.35,-.7},{.63,.52,1.1});
Body coal({-.56,-.24,-1},.125,{.72,.45,-.39},{1.,.17,.05});
const Body& mainBody() { return env==1?earth:env==2?titan:env==3?ice:eclipse; }
const Body& moon() { return env==1?luna:env==2?basalt:env==3?crystal:coal; }

// An emission field with folded filaments, extinction by dark dust, and star nurseries.
V nebula(V d) {
  V axis[]={{},{.37,-1,-.1},{.55,.9,.03},{.48,-.75,.05},{.28,.95,.065}};
  F a=d.dot(axis[env].norm());
  V p=d*2+V(env*17,5,1);
  F curve=a+.29f*fractal(p,4);
  F galaxy=bell(curve*3.2);
  F clouds=fractal(p*1.36f+warp(p*1.85f,5)*.83f,8,.68f);
  V space[]={{},{.004,.014,.038},{.025,.012,.023},{.015,.009,.048},{.025,.004,.015}};
  V gas[]={{},{.052,.136,.26},{.35,.138,.074},{.19,.082,.38},{.35,.031,.046}};
  V plasma[]={{},{.52,.34,.26},{.8,.52,.22},{.09,.62,.82},{.70,.159,.07}};
  V result=space[env]*(1.5f+.5f*noise(p));
  result+=gas[env]*((clouds+.65f)*(.34f+galaxy*.76f));
  V q=p*3.8f+warp(p*1.37f,6)*1.92f;
  F lanes=fractal(q,9,.63f)+.35f*clouds;
  F haze=saturate((1-.70f*abs(curve))*(.54f+.76f*lanes));
  F edge=fractal(q*2.07f,7,.68f);
  F age=smooth(-.15,.55,fractal(p+V(8,1,13),5)+.2*lanes);
  F dust=smooth(-.06,.38,edge-.48f*lanes);
  V bright=mix(gas[env],plasma[env],age);
  result+=bright*(galaxy*(sq(haze)*.95f+.08f));
  result+=mix(bright,gray(1),.30f)*(galaxy*bell((curve-.1f*lanes)*9.f)*sq(saturate(.46f+lanes*.55f))*.7f);
  result=result*(1-.78f*dust*galaxy);
  // Unresolved stars along the galactic band.
  F salt = noise(p*2600.f);
  result+=mix(bright,gray(1),.72f)*(galaxy*(.23f+haze)*max(0.f,sq(salt)-.34f)*1.5f);
  result+=gray(salt*.012f);
  F exposure=env==4?.35f:env==1?.32f:.49f;
  return result*(exposure*(.93f+clouds*.37f+lanes*.32f))+space[env]*.53f;
}

// Projected ocean, terrain and cloud shadows. Deliberately more contrast near
// grazing angles than physical scattering for a distinct planet against black.
V surface(V n, V sun, F mu, bool glacial) {
  V p=n*5.1f + V(6,12,19);
  F alt = fractal(p*1.2f+warp(p*2.2f,5)*.65f,12,.64f)+.095f;
  F land=smooth(-.012,.022,alt);
  F crags=abs(fractal(p*10,10,.70f));
  F rock=fractal(p*78,7,.71f);
  V continental=mix(V(.11,.135,.124),V(.46,.36,.249),smooth(.08,.65,crags));
  continental=mix(continental,V(.93,.95,1),smooth(.27,.7,crags+.4*rock+.15*alt)*.86f);
  V ocean=mix(V(.015,.105,.232),V(.053,.41,.56),smooth(-.16,.05,alt)*.6);
  V col=mix(ocean,continental,land);
  if(glacial) col=mix(V(.043,.15,.23),V(.58,.8,.98),smooth(.09,.52,alt+crags*.4f));
  V offset=warp(p*1.8f,6);
  V cloudP=p*4.8f+offset*1.72f;
  F storm=fractal(p*1.9f+offset*.6f,6);
  F cirrus=fractal(V(cloudP.x*1.2f,cloudP.y*4,cloudP.z*1.4f),10,.67f);
  F cumulus=fractal(cloudP*2.4f,9,.68f);
  F shadow=fractal(cloudP*2.4f+sun*.35f,7,.68f);
  F density=.60f*storm+.45f*cirrus+.77f*cumulus;
  F cover=smooth(.12,.55,density);
  F shade=smooth(.12,.42,.6f*storm+.45f*cirrus+.77f*shadow);
  F l=n.dot(sun), light=smooth(-.10,.51,l);
  col=col*(1-.56f*shade);
  F spec=pow(saturate(n.dot((sun-mainBody().c).norm())),19.f)*(1-land);
  col+=V(.36,.46,.55)*spec;
  col=mix(col,V(.87,.91,1)*(.82f+.21f*(cumulus-shadow)+.16f*cirrus),cover);
  col+=V(.015,.073,.16)*(.94f-.75f*mu);
  V night=V(.008,.018,.049)+col*V(.081,.105,.19);
  F clusters=fractal(p*52,7,.72f);
  F coastal=bell((alt-.05f)*6.5f)*smooth(-.024,.01,alt);
  F lights=(.7f*coastal+.3f*land)*saturate(1-1.2f*cover)*smooth(.13,.84,clusters);
  F street=smooth(-.2,.76,fractal(p*670,3,.76f));
  night+=V(1.25,.63,.2)*(lights*street*(.29f+1.88f*street));
  V daylight=mix(V(1.35,.72,.51),V(.91,1,1.05),smooth(-.04,.27,l));
  return mix(night,col*daylight*(.65f+.49f*l),light);
}
V gasGiant(V n, F l) {
  V p=n*4;
  F lat=n.dot(V(-.3,.9,.28).norm());
  V q=p+warp(p*1.9f,6)*.43f;
  F swirls = fractal(q*3.8f,8,.61f);
  F u=lat+.011*swirls+.018*fractal(q*1.5f,4);
  F band=.55f+.28f*sin(u*75)+.12f*sin(u*244)+.22f*sin(u*20)+.22f*swirls;
  F veins=fractal(V(u*258,p.x*3,p.z*3),7,.69f);
  V col=mix(V(.43,.13,.044),V(.99,.70,.36),rise(band));
  col=mix(col,V(1.,.90,.67),smooth(.2,.55,veins)*.62f);
  col=col*(.76f+swirls*.27f+.13f*veins);
  return col*(.1f+.9f*smooth(-.18,.75,l));
}
V rocky(V n, F l, V light) {
  V p=n*5;
  F f=fractal(p,10,.65f);
  F c=0;
  F rim=0;
  for(F scl=1;scl<28;scl*=2.45f){
    V a=p*scl;
    V cell(floor(a.x),floor(a.y),floor(a.z));
    V center=cell+gray(.5f)+V(noise(cell),noise(cell+gray(11)),noise(cell+gray(4)))*.25f;
    V o=a-center;
    F r=o.len()/(.28f+.13f*noise(cell+V(6,4,1)));
    F h=o.dot(light)*3.2f;
    c+=smooth(1,.55,r)*(.16f+.51f*h);
    rim+=bell((r-.89)*8)*(.23f+.24f*h);
  }
  F crags=fractal(p*24,6,.66f);
  F g=fractal(p*24+light*.17f,6,.66f);
  V albedo=mix({.36,.32,.30},{.64,.66,.71},.56+.67*f);
  if(env==3) albedo=albedo*V(.73,.86,1.1);
  if(env==4) albedo=albedo*V(1.5,.52,.28);
  return albedo*(.07f+max(0.f,l+.38f*(crags-g)+c+rim)*smooth(-.21,.22,l));
}
V corona(V d,V center,F dist,F r,V air){
  V outward=(d-center*d.dot(center)).norm();
  V plasma={1,.34,.08};
  V f=outward*4+d*9;
  F field=fractal(f+warp(f)*.9f,7,.68f);
  F spikes=fractal(outward*55+V(dist*20,0,0),5,.72f);
  F width=max(.005f,.032f+field*.036f+.023f*spikes);
  V flame=plasma*(exp(-abs(dist)/width)*(1.2f+spikes*.53f));
  flame+=V(1,.73,.32)*bell(dist*150);
  flame+=air*(.26f*bell(dist*5)+.09f*bell(dist*2));
  F wisps=fractal(outward*9+d*33+warp(f,5)*1.8f,7,.71f);
  return flame+plasma*(.35f*sq(wisps+.4f)*bell(dist/r*4));
}

V planet(V bg,V ray,const Body& b,bool satellite){
  F dot=ray.dot(b.c);
  if(dot<-.08f) return bg;
  F disc=sqrt(1-b.r*b.r);
  F gap=disc-dot;
  F width=satellite?.003f:.024f;
  F dist=(sqrt(max(0.f,1-dot*dot))-b.r);
  bool black=env==4&&!satellite;
  F weight=smooth(-.08f,.38f,dot)*smooth(width*(black?30:9),width*(black?25:6),dist);

  if(dist>width*(black?30:9)) return bg;
  V nearN=(ray*dot-b.c)/b.r;
  F sun=nearN.dot(b.light);
  V atmosphere=b.air*(.28f+.97f*smooth(-.48,.51,sun));
  if(gap>0){
    if(black) return bg+corona(ray,b.c,dist,b.r,b.air)*weight;
    F f=dist/width;
    return bg+atmosphere*weight*((satellite?.28f:1.f)*(.84f*exp(-f*3.7f)+.38f*exp(-f*.61f)+.045f*exp(-f*.31f)));
  }
  F chord=sqrt(max(0.f,dot*dot-disc*disc));
  V n=(ray*(dot-chord)-b.c)/b.r;
  F l=n.dot(b.light);
  F mu=chord/b.r;
  if(black){
    V dark=V(.010,.004,.014)+gray(.007*noise(n*4));
    return dark+V(1,.18,.02)*(.7f*exp(-mu*34)+.036f*exp(-mu*2));
  }
  V col=satellite?rocky(n,l,b.light):env==2?gasGiant(n,l):surface(n,b.light,mu,env==3);
  if(satellite) return col+atmosphere*(.28f*exp(-6*mu))+(env==1?V(.006,.016,.032):V());
  if(env==3){
    F lat=n.dot(V(.3,.55,-.48));
    F arc=.54f+.055f*fractal(n*4,6);
    F band=(bell((lat-arc)*61)+.35f*bell((lat-arc+.028)*112))*(.51f+.28f*noise(n*316));
    col+=V(.23,1,.83)*band;
  }
  F h=exp(-mu*4.8f);
  V fresnel=mix(b.air*.24f,atmosphere,smooth(-.73,.34,sun));
  col=col*(1-.67f*h)+fresnel*(1.13f*h+.56f*exp(-mu*16));
  col+=V(.58,.91,1.)*(exp(-mu*23)*smooth(-.27,.27,sun));
  return col;
}

V rings(V bg,V d){
  V axis=V(.26,.91,-.215).norm();
  F t=titan.c.dot(axis)/d.dot(axis);
  if(t<=0) return bg;
  F r=(d*t-titan.c).len();
  F dot=titan.c.dot(d);
  if(r<.63f||r>1.32f||(dot>0 && 1-dot*dot<sq(titan.r)&&t>dot)) return bg;
  F bands=fractal(V(r*175,7,3),6);
  F edge=smooth(.70,.735,r)*smooth(1.11,1.04,r);
  F opacity=(.32f+.13f*sin(r*59)+.075f*sin(r*733)+.28f*bands)*edge;
  opacity*=1-smooth(.94,.947,r)*smooth(.98,.965,r);
  return mix(bg,V(.79,.49,.31)+gray(.25f*bands),saturate(opacity));
}
// Green and violet curtains above Silex. The coordinates are relative to the ice
// giant so the horizon remains the brightest part of the aurora in every view.
V aurora(V d) {
  F gap=sqrt(1-ice.r*ice.r)-d.dot(ice.c);
  if(gap<-.03f||gap>.33f) return {};
  V radial=(d-ice.c*d.dot(ice.c)).norm();
  F f=fractal(radial*3.81f,5);
  F fold=.075f+.055f*f+.024f*fractal(radial*12,4,.45f);
  F h=gap-fold;
  F strand=fractal(radial*165+d*23,5,.7f)*.66f+1;
  V start=V(.026,.77,.58);
  V end=V(.46,.10,.69);
  F span=.097f+.048f*fractal(radial*16,3);
  V light=mix(start,end,smooth(-.023f,.095f,h));
  F ribbon=bell(h*47)*.27f+smooth(-.014,.003,h)*exp(-max(h,0.f)*21)*saturate(strand);
  F fringe=smooth(.24f,0.f,h)*smooth(-.03f,.018f,gap)*smooth(-.29f,.46f,fractal(radial*3,4));
  return (light*ribbon*(.37f+.62f*strand)+end*(.38f*bell((h-span)*24)*strand))*fringe;
}
V sky(V d) {
  V col=nebula(d);
  col=planet(col,d,mainBody(),false);
  if(env==2) col=rings(col,d);
  if(env==3) col+=aurora(d);
  col=planet(col,d,moon(),true);
  V sun[]={{},{.254f,-.024f,-1},{.45f,.24f,-1},{-.38f,.043f,-1},{.37f,.49f,-1}};
  V color[]={{},{1,.68,.41},{1,.5,.24},{.51,.74,1},{1,.25,.06}};
  if(env!=4){
    V ray=d-sun[env].norm();
    F x=ray.len();
    F glow=.15f*exp(-3.15f*x)+.55f*exp(-12*x)+1.48f*exp(-41*x);
    F halo=.16f*bell(ray.y*440)*bell(ray.x*3.7f);
    col+=color[env]*(glow+halo)+gray(1.5f*bell(x*57)+.26f*bell(x*20));
  }
  return col;
}
unsigned char mapColor(F x){
  x=max(0.f,x);
  F value = x>.72f ? .72f+.28f*(1-exp(-3.58f*(x-.72f))) : x;
  return static_cast<unsigned char>(saturate(value)*255+.5f);
}
int main(int argc, char** argv){
  if(argc<3)return 1;
  for(size_t i=0;i<sizeof(lut)/sizeof(lut[0]);i++)lut[i]=hash32(i)*2-1;
  env=atoi(argv[1]);
  int w=atoi(argv[2]);
  bool preview=argc>3;
  int h=preview?w*9/16:w/2;
  vector<unsigned char> pixels(w*h*3);
  #pragma omp parallel for schedule(dynamic,4)
  for(int y=0;y<h;y++){
    for(int x=0;x<w;x++) {
      F u=(x+.5f)/w-.5f, v=.5f-(y+.5f)/h;
      F a=u*pi*2,b=v*pi;
      V d=preview?V(u*.89f*w/h,v*.89f,-1).norm():V(sin(a)*cos(b),sin(b),-cos(a)*cos(b));
      V col=sky(d);
      F dither=(hash32(y*w+x)-.5f)*.0075f;
      int i=(x+w*y)*3;
      pixels[i]=mapColor(col.x+dither);
      pixels[i+1]=mapColor(col.y+dither);
      pixels[i+2]=mapColor(col.z+dither);
    }
  }
  printf("P6\n%d %d\n255\n",w,h);
  fwrite(pixels.data(),pixels.size(),1,stdout);
}
