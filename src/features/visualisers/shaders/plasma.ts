/** Plasma suite: the iris eye and the energy waveform. */

export const EyeFS = `precision highp float;
uniform vec2 uRes;uniform float uT,uBass,uMid,uHigh,uBeat;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
void main(){
  vec2 vUv=gl_FragCoord.xy/uRes;
  vec2 p=(vUv-.5)*vec2(uRes.x/uRes.y,1.);
  float r=length(p);
  float a=atan(p.y,p.x);
  float pupil=.085+uBeat*.012;
  float irisOuter=.235+uBass*.03;
  float eyeOuter=.29;
  float n1=noise(vec2(a*6.2+uT*.25,r*18.-uT*.7));
  float n2=noise(vec2(a*13.-uT*.18,r*42.+uT*.4));
  float fibers=smoothstep(.35,.95,n1*.65+n2*.55);
  float ang=sin(a*46.+uT*.9)*.5+.5;
  vec3 magenta=vec3(1.,.38,.92);
  vec3 violet=vec3(.72,.25,1.);
  vec3 green=vec3(.16,1.,.32);
  vec3 iris=mix(magenta,violet,smoothstep(.1,.9,r/.26));
  iris=mix(iris,vec3(1.,.85,1.),fibers*.55);
  float mask=smoothstep(pupil-.006,pupil+.006,r)*smoothstep(irisOuter+.01,irisOuter-.01,r);
  float irisGlow=exp(-pow((r-irisOuter)/.012,2.))*1.4;
  vec3 outside=mix(vec3(.03,.32,.12),vec3(.55,1.,.45),pow(max(0.,1.-abs(r-irisOuter)/.16),2.)*1.1);
  outside*= .55+.75*noise(vec2(a*8.+uT*.5,r*26.));
  outside*=smoothstep(eyeOuter,irisOuter+.02,r);
  vec3 col=vec3(0.);
  col+=iris*mask*(.85+fibers*.6);
  col+=vec3(1.,.55,1.)*irisGlow*(.8+uMid*1.2);
  col+=outside;
  col+=vec3(1.,.4,.95)*exp(-abs(r-irisOuter)*70.)*.6;
  col+=vec3(.6,1.,.7)*exp(-abs(r-eyeOuter)*90.)*.35;
  col+=vec3(.15,.9,.35)*(1.-smoothstep(pupil,.02,r))*.0;
  col*=1.-smoothstep(.32,.62,r);
  gl_FragColor=vec4(col,1.);
}`;

export const WaveFS = `precision highp float;
uniform vec2 uRes;uniform float uT,uBass,uMid,uHigh,uBeat,uLevel;
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float waveAt(float x,float seed){
  return sin(x*6.0+uT*1.6+seed)*.06+sin(x*13.0-uT*2.3+seed*1.7)*.028+
         sin(x*27.0+uT*3.4+seed*.6)*.012+ (noise(vec2(x*9.,uT*.8+seed))-.5)*.03*(1.+uMid*1.4);
}
void main(){
  vec2 vUv=gl_FragCoord.xy/uRes;
  vec2 uv=vUv;
  float aspect=uRes.x/uRes.y;
  vec3 col=vec3(.004,.004,.006);
  // chromatic ghost ribbons behind the trace
  for(int k=0;k<7;k++){
    float fk=float(k);
    float amp=(.35+uLevel*1.4)*pow(.82,fk);
    float x=uv.x*aspect*2.2;
    float y=waveAt(x+uT*.15*fk,fk*1.3)*amp*(1.+uBass*.6);
    float d=abs((uv.y-.5)*aspect-y);
    vec3 tint=mix(vec3(1.,.28,.75),vec3(.28,.8,1.),fk/6.);
    col+=tint*exp(-d*d*(3000./(1.+fk*1.4)))*.09*(1.-fk*.1);
  }
  float x=uv.x*aspect*2.2;
  float y=waveAt(x,0.)*(.5+uBass*.9);
  float d=abs((uv.y-.5)*aspect-y);
  float core=exp(-d*d*9000.);
  float glow=exp(-d*d*420.);
  col+=vec3(1.)*core*1.6+vec3(.85,.9,1.)*glow*.35;
  col+=vec3(.9,.95,1.)*(noise(uv*uRes.xy*.7+uT)-.5)*.025*(1.+uHigh*2.);
  gl_FragColor=vec4(col,1.);
}`;
