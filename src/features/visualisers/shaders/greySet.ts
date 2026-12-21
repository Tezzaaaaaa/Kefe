/** Greyscale suite: op-art ring grid, spectral spikes and the classic orb. */

export const OpArtFS = `precision highp float;
uniform vec2 uRes;uniform float uT,uBass,uMid,uHigh,uDpr;
float hash(vec2 p){p=fract(p*vec2(127.1,311.7));p+=dot(p,p+34.7);return fract(p.x*p.y);}
void main(){
  vec2 vUv=gl_FragCoord.xy/uRes;
  vec2 uv=vUv;vec2 p=(uv-.5)*vec2(uRes.x/uRes.y,1.);
  float cell=.14;
  vec2 g=floor(p/cell);
  vec2 f=fract(p/cell)-.5;
  float h=hash(g);
  vec2 q=f*cell;
  float pulse=0.55+0.45*sin(uT*.9+h*6.2831);
  float rings=sin(length(q)*170.*(.8+h*.4)-uT*1.6*((g.x+g.y)*.05+1.));
  float ink=smoothstep(.2,-.2,rings);
  float edge=smoothstep(.5,.44,length(f));
  vec3 col=mix(vec3(.045),vec3(.78),ink*edge*.9);
  float vign=smoothstep(1.05,.25,length(p));
  col=mix(vec3(.02),col,vign);
  col*= .92+.08*sin(uT*3.1);
  gl_FragColor=vec4(col,1.);
}`;

export const SpikesFS = `precision highp float;
uniform vec2 uRes;uniform float uT,uBass,uMid,uHigh,uBeat,uLevel;
float hash(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*45758.545);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
void main(){
  vec2 vUv=gl_FragCoord.xy/uRes;
  vec2 p=(vUv-.5)*vec2(uRes.x/uRes.y,1.);
  float a=atan(p.y,p.x);
  float r=length(p);
  float bands=110.;
  float seg=floor((a/6.2831853+.5)*bands);
  float seed=hash(vec2(seg,3.7));
  float energy=mix(uMid,uHigh,seed)*1.6+uBass*.7;
  float len=.12+energy*.42;
  float spike=smoothstep(len,.0,r)*smoothstep(.0,.03,r);
  spike*=smoothstep(.55,.15,abs(fract((a/6.2831853+.5)*bands)-.5));
  float n=noise(vec2(r*9.-uT*.6,seg*.3));
  spike*=.55+.75*n;
  float core=exp(-r*7.)*(1.+uBeat*2.);
  vec3 hot=vec3(1.,.86,.18);
  vec3 warm=vec3(1.,.24,.18);
  vec3 cool=vec3(.2,.8,1.);
  vec3 col=mix(hot,warm,smoothstep(.0,.7,n));
  col=mix(col,cool,smoothstep(.55,1.,r*1.6+seed*.35));
  vec3 outc=col*(spike*1.5+core*.8);
  outc+=vec3(.9,.95,1.)*exp(-r*30.)*uLevel*.6;
  gl_FragColor=vec4(outc,1.);
}`;

export const OrbFS = `precision highp float;
uniform vec2 uRes;uniform float uT,uBass,uMid,uHigh,uBeat;
float hash(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec3 x){vec3 p=floor(x),f=fract(x);f=f*f*(3.-2.*f);
  return mix(mix(mix(hash(p),hash(p+vec3(1,0,0)),f.x),mix(hash(p+vec3(0,1,0)),hash(p+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash(p+vec3(0,0,1)),hash(p+vec3(1,0,1)),f.x),mix(hash(p+vec3(0,1,1)),hash(p+vec3(1,1,1)),f.x),f.y),f.z);}
void main(){
  vec2 vUv=gl_FragCoord.xy/uRes;
  vec2 p=(vUv-.5)*vec2(uRes.x/uRes.y,1.);
  float R=.40;
  vec3 n=vec3(p/R,0.);
  float r2=dot(n.xy,n.xy);
  if(r2>1.){gl_FragColor=vec4(0.,0.,0.,1.);return;}
  n.z=sqrt(1.-r2);
  float t=uT*.35;
  float disp=noise(n*2.6+vec3(t,t*.7,t*.4))*0.5+noise(n*5.4-vec3(t*.8,t*.5,0.))*0.25;
  disp+=(uBass*.45+uBeat*.2)*noise(n*3.1+vec3(t*1.4));
  vec3 q=normalize(n+disp*.13);
  float lam=clamp(dot(q,normalize(vec3(-.55,.6,.75))),0.,1.);
  float fill=clamp(dot(q,normalize(vec3(.6,-.4,.5))),0.,1.);
  float spec=pow(clamp(dot(reflect(-normalize(vec3(-.55,.6,.75)),q),vec3(0.,0.,1.)),0.,1.),26.);
  float shade=.28+.72*lam;
  vec3 col=vec3(shade)*.92+vec3(.12,.13,.15)*fill;
  col+=vec3(1.,.98,.94)*spec*.35;
  float fres=pow(1.-n.z,3.);
  col+=vec3(.35,.45,.55)*fres*.3;
  col=mix(vec3(0.),col,smoothstep(1.,.985,r2*1.0));
  gl_FragColor=vec4(col,1.);
}`;
