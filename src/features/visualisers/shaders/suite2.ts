/* Fragment shaders from the reference Suite 2 engine. */

export const FractalGlassFS = `precision highp float;
uniform vec2 uRes;uniform float uT,uBass,uMid,uHigh,uDpr,uRib,uRefr,uGrain;uniform vec3 uPh;uniform sampler2D uFFT;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<3;i++){s+=a*n(p);p=p*2.03+vec2(7.1,3.7);a*=.5;}return s/.875;}
vec3 ramp(float u){
 vec3 c=vec3(.08,.50,.72);
 c=mix(c,vec3(.02,.20,.45),smoothstep(-2.4,-1.7,u));
 c=mix(c,vec3(.01,.05,.17),smoothstep(-1.7,-1.1,u));
 c=mix(c,vec3(.14,.04,.30),smoothstep(-1.1,-.55,u));
 c=mix(c,vec3(.62,.04,.36),smoothstep(-.55,-.15,u));
 c=mix(c,vec3(.96,.10,.30),smoothstep(-.15,.2,u));
 c=mix(c,vec3(1.,.38,.24),smoothstep(.2,.6,u));
 c=mix(c,vec3(1.,.62,.38),smoothstep(.6,1.05,u));
 c=mix(c,vec3(1.,.80,.62),smoothstep(1.05,1.55,u));
 c=mix(c,vec3(.40,.70,.86),smoothstep(1.55,2.05,u));
 c=mix(c,vec3(.04,.28,.44),smoothstep(2.05,2.7,u));
 c=mix(c,vec3(.01,.07,.19),smoothstep(2.7,3.4,u));
 return c;}
void main(){
 vec2 uv=gl_FragCoord.xy/uRes;uv.y=1.-uv.y;
 float N=max(6.,floor(uRes.x/(uRib*uDpr)));
 float x=uv.x*N,rib=floor(x),f=fract(x),r=h(vec2(rib,3.));
 float cx=(rib+.5)/N;
 float k=(3.4+2.2*r+uBass*4.5)*uRefr/N;
 float sx=cx+(f-.5)*k;
 float amp=texture2D(uFFT,vec2(abs(cx-.5)*1.5+.01,.5)).r;
 float asp=uRes.y/uRes.x;
 vec2 p=vec2(sx,uv.y*asp);
 vec2 q=vec2(fbm(p*2.2+uPh.xy),fbm(p*2.2+vec2(5.2,1.3)-uPh.yz));
 vec2 p2=p+(q-.5)*(.35+uMid*.7+amp*.15);
 float ang=.9+sin(uPh.z)*.7+(q.x-.5)*.6;
 vec2 dir=vec2(cos(ang),sin(ang));
 vec2 cen=vec2(.5+.42*sin(uPh.x),(.5+.4*sin(uPh.y*1.3+1.))*asp);
 float wd=.2+.1*sin(uPh.z*.8+2.)+uBass*.12;
 float u=dot(p2-cen,dir)/wd+(q.y-.5)*1.2-amp*.25;
 vec3 col=ramp(u);
 col*=.92+amp+.7+uBass*.18;
 float e=abs(f-.5)*2.;
 col*=1.-.24*pow(e,5.);
 col*=.86+.22*smoothstep(0.,1.,f)*(.55+r);
 vec2 vg=uv-.5;col*=1.-.35*dot(vg,vg);
 float g=h(gl_FragCoord.xy+fract(uT)*91.)-.5;
 col+=g*(.07+uHigh*.09)*uGrain;
 gl_FragColor=vec4(clamp(col,0.,1.),1.);}`;

export const HaloFS = `precision highp float;
uniform vec2 uRes;uniform float uT,uBass,uMid,uHigh,uDpr,uGrain;uniform vec3 uPh,uKick;uniform sampler2D uFFT;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*n(p);p=p*2.02+vec2(5.3,1.7);a*=.5;}return s/.9375;}
void main(){
 vec2 uv=gl_FragCoord.xy/uRes;
 float asp=uRes.x/uRes.y;
 vec2 p=vec2((uv.x-.5)*asp,uv.y-.5);
 float amp=texture2D(uFFT,vec2(abs(uv.x-.5)*1.5+.01,.5)).r;
 vec2 q=vec2(fbm(p*1.1+uPh.xy+uKick.xy*.55),fbm(p*1.1+vec2(3.1,7.4)-uPh.yz-uKick.yx*.45));
 vec2 w=p+(q-.5)*(1.2+uMid*1.5);
 vec2 c1=vec2(sin(uPh.x*.9)*.9,cos(uPh.y*.8)*.8-.1)+uKick.xy*.55;
 float arc=length(w-c1);
 float field=fbm(w*1.3+uPh.z*.4)*.8+(1.-smoothstep(0.,1.1+uBass*.85+uKick.z*.5,arc))*1.1+amp*.18;
 float th=.58-uBass*.25;
 float soft=.1+.04*uHigh;
 float m=smoothstep(th-soft,th+soft,field);
 float t2=fbm(w*.9+vec2(2.,uPh.x*.3));
 vec3 dark=mix(vec3(.008,.008,.025),vec3(.16,.09,.12),smoothstep(.3,.8,t2));
 vec3 lite=mix(vec3(.93,.92,.95),vec3(.74,.72,.93),smoothstep(.35,.75,fbm(w*1.6-uPh.z*.2)));
 vec3 col=mix(dark,lite,m);
 float edge=exp(-pow((field-th)/(soft*1.6),2.));
 float side=smoothstep(.35,.65,fbm(w*1.2+vec2(8.,uPh.y*.4)));
 vec3 glow=mix(vec3(.18,.28,.98),vec3(1.,.55,.22),side);
 col+=glow*edge*(.65+uBass*1.2+amp*.35)*(1.-m*.5);
 vec2 d1=vec2(uv.x-.5-.25*sin(uPh.z)-.1*uKick.y,uv.y-1.);
 col+=vec3(.15,.45,.95)*exp(-dot(d1*d1,vec2(40.,160.)))*.9*(.5+uMid);
 vec2 d2=vec2(uv.x-.05-.12*uKick.x,uv.y-.02-.08*uKick.y);
 col+=vec3(1.,.7,.42)*exp(-dot(d2*d2,vec2(14.,40.)))*.8*(.6+uBass)*(1.-m);
 col+=vec3(.35,.4,.95)*smoothstep(.12,0.,uv.y)*.3*(.4+uHigh);
 float g=h(gl_FragCoord.xy+fract(uT)*91.)-.5;
 col+=g*(.05+uHigh*.05)*uGrain;
 col+=sin((gl_FragCoord.x+gl_FragCoord.y)*.9/uDpr)*.006*(1.-m);
 gl_FragColor=vec4(clamp(col,0.,1.),1.);}`;

export const SilkFS = `precision highp float;
uniform vec2 uRes;uniform float uT,uBass,uMid,uHigh,uDpr,uGrain;uniform vec3 uPh;uniform float uCol,uRip;uniform sampler2D uFFT;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*n(p);p=p*2.02+vec2(5.3,1.7);a*=.5;}return s/.9375;}
vec3 rimOf(float k){float m=k;if(m<.5)return vec3(1.,.40,.15);if(m<1.5)return vec3(.96,.55,.40);if(m<2.5)return vec3(1.,.70,.30);if(m<3.5)return vec3(.62,1.,.78);if(m<4.5)return vec3(.80,.55,1.);return vec3(1.,.12,.95);}
vec3 bgA(float k){float m=k;if(m<.5)return vec3(.05,.08,.30);if(m<1.5)return vec3(.03,.24,.26);if(m<2.5)return vec3(.18,.08,.42);if(m<3.5)return vec3(.03,.26,.24);if(m<4.5)return vec3(.24,.08,.40);return vec3(.99,.88,.72);}
vec3 bgB(float k){float m=k;if(m<.5)return vec3(.42,.16,.10);if(m<1.5)return vec3(.40,.13,.20);if(m<2.5)return vec3(.42,.17,.14);if(m<3.5)return vec3(.34,.30,.12);if(m<4.5)return vec3(.05,.26,.38);return vec3(.98,.80,.62);}
float ripH(float rd,float rip){
 float hs=0.;
 for(int i=0;i<3;i++){
  float rho=fract(rip+float(i)/3.);
  float pos=rho*.6;
  float amp=pow(1.-rho,1.5)*smoothstep(0.,.1,rho);
  float x=(rd-pos)/.045;
  hs+=amp*(exp(-x*x)-.4*exp(-x*x*.25));
 }
 return hs;}
vec3 field(float k,vec2 pw,float T){
 float m=k;
 if(m>4.5){vec2 hc=vec2(.28,-.30)+.05*vec2(sin(T*.5),cos(T*.4));float tt=length(pw-hc)/1.5;
  vec3 cl=mix(vec3(1.,.90,.74),vec3(1.,.66,.30),smoothstep(0.,.25,tt));
  cl=mix(cl,vec3(1.,.43,.05),smoothstep(.2,.5,tt));
  cl=mix(cl,vec3(1.,.30,.45),smoothstep(.45,.8,tt));
  cl=mix(cl,vec3(.95,.08,.95),smoothstep(.75,1.05,tt));return cl;}
 vec3 c0,c1,c2,c3,c4;vec2 b0,b1,b2,b3,b4;
 if(m<.5){c0=vec3(.02,.03,.09);b0=vec2(0.,.8);c1=vec3(.03,.18,.75);b1=vec2(0.,.25);c2=vec3(.55,.72,.97);b2=vec2(-.1,-.2);c3=vec3(.93,.72,.93);b3=vec2(0.,-.5);c4=vec3(1.,.33,.12);b4=vec2(0.,-.95);}
 else if(m<1.5){c0=vec3(.95,.55,.62);b0=vec2(-.5,.4);c1=vec3(.12,.62,.55);b1=vec2(-.1,.3);c2=vec3(.03,.07,.08);b2=vec2(.15,-.05);c3=vec3(.93,.36,.26);b3=vec2(.3,-.5);c4=vec3(.96,.62,.22);b4=vec2(.2,-.85);}
 else if(m<2.5){c0=vec3(.30,.12,.85);b0=vec2(-.4,.5);c1=vec3(.90,.14,.52);b1=vec2(.4,.3);c2=vec3(.03,.02,.10);b2=vec2(0.,0.);c3=vec3(1.,.62,.18);b3=vec2(-.3,-.5);c4=vec3(1.,.90,.74);b4=vec2(.3,-.9);}
 else if(m<3.5){c0=vec3(.01,.08,.10);b0=vec2(.3,.6);c1=vec3(.05,.55,.45);b1=vec2(-.2,.25);c2=vec3(.55,.95,.70);b2=vec2(.1,-.1);c3=vec3(.98,.95,.60);b3=vec2(-.3,-.5);c4=vec3(.95,.55,.35);b4=vec2(.2,-.9);}
 else if(m<4.5){c0=vec3(.10,.02,.18);b0=vec2(-.3,.6);c1=vec3(.55,.15,.90);b1=vec2(.3,.2);c2=vec3(.95,.35,.75);b2=vec2(-.1,-.2);c3=vec3(.30,.85,.95);b3=vec2(.25,-.55);c4=vec3(.90,.98,1.);b4=vec2(-.2,-.9);}
 float s2=.30*(1.+uBass*.5);
 vec2 d0=pw-b0-vec2(sin(T*.37+1.),cos(T*.29+2.))*.28;
 vec2 d1=pw-b1-vec2(sin(T*.31+2.5),cos(T*.41+.7))*.28;
 vec2 d2=pw-b2-vec2(sin(T*.43+4.),cos(T*.33+3.1))*.28;
 vec2 d3=pw-b3-vec2(sin(T*.29+5.2),cos(T*.38+1.4))*.28;
 vec2 d4=pw-b4-vec2(sin(T*.35+.3),cos(T*.27+4.4))*.28;
 float w0=exp(-dot(d0,d0)/s2),w1=exp(-dot(d1,d1)/s2),w2=exp(-dot(d2,d2)/s2),w3=exp(-dot(d3,d3)/s2),w4=exp(-dot(d4,d4)/s2);
 return (c0*w0+c1*w1+c2*w2+c3*w3+c4*w4)/(w0+w1+w2+w3+w4+1e-4);}
void main(){
 vec2 p=(gl_FragCoord.xy-.5*uRes)/uRes.y;
 float r=length(p),ang=atan(p.y,p.x);
 vec2 cc=vec2(cos(ang),sin(ang));
 float sp=texture2D(uFFT,vec2(abs(sin(ang))*.5+.01,.5)).r;
 float en=clamp(uBass*.8+uMid*.6+uHigh*.3,0.,1.);
 float c=uCol;
 float k=floor(c),t=fract(c);
 float e=smoothstep(0.,1.,smoothstep(.05,.95,t));
 float ka=min(k,5.),kb=min(k+1.,5.);
 float be=smoothstep(.15,.95,e);
 float fin=mix(step(4.5,ka),step(4.5,kb),be);
 float lim=min(.5,.5*uRes.x/uRes.y);
 float grow=1.-exp(-min(k+e,5.)*.3);
 float R=lim*(.30+.54*grow)*(1.+en*.10);
 float rn=r/R;
 vec2 pn=p/R;
 float z=sqrt(max(0.,1.-dot(pn,pn)));
 vec2 pw=pn*(.8+.3*(1.-z));
 vec2 q=vec2(fbm(pw*1.2+vec2(uPh.x*.1,uPh.y*.08)),fbm(pw*1.2+vec2(4.2,1.9)-uPh.yz*.1));
 vec2 pw2=pw+(q-.5)*(.5+uMid*.7);
 float T=uPh.y*1.2;
 float Rf=mix(-.5,1.9,e);
 vec2 ctr=vec2(sin(uPh.z*.3),cos(uPh.z*.25))*.15;
 float dist=length(pw2-ctr)+(fbm(pw2*1.3+uPh.z*.2)-.5)*.3;
 float m=smoothstep(Rf+.35,Rf-.35,dist);
 vec3 inner=mix(field(ka,pw2,T),field(kb,pw2,T),m);
 vec3 rimCol=mix(rimOf(ka),rimOf(kb),smoothstep(.5,1.,e));
 inner+=rimOf(kb)*exp(-pow((dist-Rf)/.25,2.))*sin(3.14159*e)*.10*(.6+uBass)*(1.-step(4.5,ka));
 float fres=pow(1.-z,2.5);
 inner=mix(inner,rimCol*1.1,fres*.55*(.6+uBass*.5)*(1.-fin*.6));
 inner*=.92+uBass*.2+sp*.15;
 float px=1./uRes.y;
 float fe=R*.22;
 float a=smoothstep(fe,-fe*.6,r-R);
 float out_=max(r-R,0.);
 float ga=uPh.z*.15;
 float gt=clamp(.5+dot(p,vec2(cos(ga),sin(ga)))*.9+(fbm(p*1.3+uPh.xy*.1)-.5)*.5,0.,1.);
 float eb=smoothstep(.25,1.,e);
 float front=mix(-.2,1.3,eb);
 float wm=smoothstep(front+.12,front-.12,r);
 float finp=mix(step(4.5,ka),step(4.5,kb),wm);
 vec3 rimP=mix(rimOf(ka),rimOf(kb),wm);
 vec3 bg=mix(mix(bgA(ka),bgB(ka),gt),mix(bgA(kb),bgB(kb),gt),wm)*(.92+uBass*.2);
 bg=mix(bg,rimP,exp(-out_/.30)*.85*finp);
 float S=R*1.5;
 float b0=1.-smoothstep(R*.6,S,r+.004),b1=1.-smoothstep(R*.6,S,r-.004);
 vec2 dir=p/max(r,1e-4);
 float amt=.35+uBass*1.1+uMid*.4;
 float dR=(ripH(out_+.004,uRip)-ripH(out_-.004,uRip))/.008;
 float xT=(r-front)/.07;
 float gT=-2.*xT/.07*sin(3.14159*eb)*exp(-xT*xT)*smoothstep(R*.9,R*1.1,r);
 float slope=((b1-b0)/.008)*R*.35+(dR*amt+gT*.9)*.016;
 vec3 nn=normalize(vec3(-dir*slope,1.));
 vec3 Ld=normalize(vec3(-.55,.6,.75));
 float lit=dot(nn,Ld)/Ld.z;
 float ao=exp(-out_/(R*.2));
 bg*=clamp(lit,.35,1.6)*(1.-.22*ao);
 bg+=rimOf(kb)*exp(-xT*xT*1.5)*sin(3.14159*eb)*.14*(1.-step(4.5,ka))*smoothstep(R*.9,R*1.1,r);
 bg+=rimCol*.05*ao*(1.-fin);
 inner=mix(inner,bg*1.15,smoothstep(.55,1.1,rn)*.5*(1.-fin*.4));
 vec3 col=mix(bg,inner,a);
 col+=rimCol*exp(-out_/.05)*.30*(1.-a)*(.6+uBass*.8)*(1.-fin);
 col+=rimCol*exp(-out_/.22)*.07*(1.-a)*(1.-fin);
 float ny=p.y/max(r,1e-4);
 col+=vec3(1.,.82,.62)*exp(-pow((rn-1.)/.03,2.))*smoothstep(.2,1.,ny)*.25*(.5+uHigh)*(1.-fin*.7);
 vec2 vg=gl_FragCoord.xy/uRes-.5;
 col*=1.-.3*dot(vg,vg);
 float g=h(gl_FragCoord.xy+fract(uT)*91.)-.5;
 col+=g*(.08+uHigh*.05)*uGrain*(.4+.6*a);
 gl_FragColor=vec4(clamp(col,0.,1.),1.);
}`;

export const HarpFS = `precision highp float;
uniform vec2 uRes;
uniform float uT,uBass,uMid,uHigh,uDpr,uGrain,uBeat,uLvl;
uniform float uStrum,uThin,uDecay;
uniform sampler2D uFFT,uHist;
float hh(float x){return fract(sin(x*127.1+311.7)*43758.5453);}
float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1.,0.)),f.x),mix(h2(i+vec2(0.,1.)),h2(i+vec2(1.,1.)),f.x),f.y);}
const float SP=.00508;
const float RP=.0322;
const float GY=.056;
const float NR=27.;
float energy(float s,float rr,float NS){
 float fs=(s+.5)/NS;
 float bin=pow(fs,1.4)*.8+.01;
 float hv=texture2D(uHist,vec2(bin,(rr+.5)/34.)).r;
 hv*=(.45+1.2*fs)*(uStrum/1.8)*1.1;
 hv*=exp(-rr/(uDecay*1.6));
 float tt=uT*.3;
 float n1=vn(vec2(s*.05,rr*.17-tt));
 float n2=vn(vec2(s*.19+9.,rr*.8-tt*1.6));
 float n3=vn(vec2(floor(s/2.)*.7,rr*.45+tt*.4+4.));
 float idle=.55*n1+.25*n2+.2*n3+.2*(1.-rr/NR)-.1;
 float e=idle*(1.-.5*uLvl)+hv*1.3;
 e+=uBeat*max(0.,.4-rr*.1)*(.6+.4*h2(vec2(s,3.)));
 return e;
}
void main(){
 vec2 p=gl_FragCoord.xy/uRes.y;
 float asp=uRes.x/uRes.y;
 float NS=floor((asp-.132)/SP);
 float gx0=(asp-NS*SP)*.5;
 float fx=(p.x-gx0)/SP;float s=floor(fx);float lx=fract(fx);
 float fy=(p.y-GY)/RP;float rr=floor(fy);float ly=fract(fy);
 float aa=.8/uRes.y;
 vec3 col=vec3(.016,.033,.048)*(1.-.35*dot(p/vec2(asp,1.)-.5,p/vec2(asp,1.)-.5)*2.);
 if(s>=0.&&s<NS&&rr>=0.&&rr<NR){
  float e=energy(s,rr,NS);
  float fl=(h2(vec2(s,rr)+floor(uT*12.))-.5)*(.05+.12*uHigh);
  float cj=(h2(vec2(s*1.7,rr*3.1))-.5)*.10;
  float thr=.54-.10*uMid;
  float st=e+fl+cj;
  float lit=smoothstep(thr-.015,thr+.015,st);
  float gho=smoothstep(thr-.14,thr-.10,st)*(1.-lit)*step(.5,h2(vec2(s+3.,rr)))*(.6+.4*uHigh);
  float sj=.82+.18*h2(vec2(s,7.));
  vec3 litC=vec3(.78,.84,.87)*sj*(.88+.14*uBeat);
  vec3 ghoC=vec3(.18,.25,.29);
  float hw=.5*uThin;
  float d=abs(lx-.5)*SP;
  float line=1.-smoothstep(hw,hw+aa,d);
  float dash=smoothstep(.06-aa/RP,.06,ly)*(1.-smoothstep(.72,.72+aa/RP,ly));
  float sdash=smoothstep(.06-aa/RP,.06,ly)*(1.-smoothstep(.30,.30+aa/RP,ly));
  col+=litC*line*dash*lit;
  col+=ghoC*line*sdash*gho;
  col+=vec3(.05,.08,.10)*lit*.9*(1.-line*dash);
  col+=vec3(.012,.02,.025)*smoothstep(.4,.7,st);
 }
 col+=(h2(gl_FragCoord.xy+fract(uT)*91.)-.5)*(.03+uHigh*.02)*uGrain;
 gl_FragColor=vec4(clamp(col,0.,1.),1.);
}`;

export const NovaFS = `precision highp float;
uniform vec2 uRes;uniform float uT,uBass,uMid,uHigh,uDpr,uGrain,uBeat,uLvl;uniform vec3 uPh;uniform sampler2D uFFT;
float h1(float x){return fract(sin(x*127.1+311.7)*43758.5453);}
float vn(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h1(i),h1(i+1.),f);}
const float TAU=6.2831853;
const float LN=240.;
void main(){
 vec2 p=(gl_FragCoord.xy-.5*uRes)/uRes.y;
 float r=length(p);
 float thp=atan(p.y,p.x)+3.14159265;
 float sc=1.+.10*uBass+.14*uBeat;
 float rr=r/sc;
 float e0=max(rr,.156)-.156;
 float gb=.5*exp(-e0/.02)+.5*exp(-e0/.12);
 vec3 glow=vec3(.36,.50,1.)*gb*(1.+.45*uBass+.5*uBeat);
 float core=1.-smoothstep(.133,.160,rr);
 vec3 col=vec3(.004,.045,.070)+glow;
 col=mix(col,vec3(1.),core);
 float lane0=floor(thp/TAU*LN);
 vec3 sp=vec3(0.);
 float dens=.95+.22*uLvl+.2*uBeat;
 float del=.0030+.0035*uHigh;
 for(int dj=-1;dj<=1;dj++){
  float lu=lane0+float(dj);
  float lm=mod(lu,LN);
  for(int k=0;k<6;k++){
   float id=lm*7.+float(k);
   float a1=h1(id*1.13+.1),a2=h1(id*2.31+.7),a3=h1(id*3.77+1.3),a4=h1(id*5.19+2.9),a5=h1(id*7.71+3.1);
   float ang=(lu+a1)/LN*TAU;
   float cl=.5+.9*vn(ang*1.4+uPh.y*.12);
   if(a5>dens*clamp(cl,0.,1.6)) continue;
   float rate=.85+.3*a2;
   float u=fract(uPh.x*rate+a3);
   float rs=(.112+.045*a4)*sc*exp(1.344*u);
   float fade=smoothstep(0.,.08,u)*pow(1.-u,1.25);
   float len=.0026+.0048*rs;
   float da=thp-ang;da=da-TAU*floor(da/TAU+.5);
   da+=(a1-.5)*u*uMid*.25;
   float across=da*r;
   float sw=.0016*(.8+.6*a3)*(1.+.5*uMid);
   float dR=r-rs;
   vec3 d3=vec3(dR-del,dR,dR+del);
   vec3 g=exp(-d3*d3/(2.*len*len));
   float gA=exp(-across*across/(2.*sw*sw));
   float tw=1.+uHigh*1.2*step(.72,h1(id+floor(uT*20.)*13.7));
   sp+=g*gA*fade*(1.6+.8*a2)*tw*(1.+.4*uBeat);
  }
 }
 col+=sp*vec3(.92,1.,1.);
 col+=(h1(dot(gl_FragCoord.xy+fract(uT)*91.,vec2(1.,57.)))-.5)*.035*uGrain;
 gl_FragColor=vec4(clamp(col,0.,1.),1.);
}`;

export const TideFS = `precision highp float;
uniform vec2 uRes;uniform float uT,uBass,uMid,uHigh,uDpr,uGrain;uniform sampler2D uHist;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
vec3 pal(float t){return mix(mix(vec3(.10,.85,.95),vec3(.55,.30,1.),smoothstep(0.,.5,t)),vec3(1.,.45,.30),smoothstep(.5,1.,t));}
void main(){
 vec2 st=gl_FragCoord.xy/uRes;
 vec3 col=mix(vec3(.01,.015,.045),vec3(.03,.02,.07),st.y);
 float xm=abs(st.x-.5)*2.;
 float sx=clamp(pow(xm,1.4)*.75+.005,0.,.999);
 float win=pow(sin(3.14159*st.x),.6);
 for(int i=0;i<34;i++){
  float k=float(33-i),d=k/33.;
  float a=texture2D(uHist,vec2(sx,(k+.5)/34.)).r;
  float base=.07+d*.62;
  float y=base+a*win*(.30-d*.12);
  float below=1.-smoothstep(y-.0015,y,st.y);
  vec3 lc=pal(d)*(.55+a*1.3+uHigh*.3);
  vec3 fc=mix(vec3(.02,.02,.06),pal(d)*.22,a)*(1.-d*.4);
  col=mix(col,fc,below);
  float e=exp(-pow((st.y-y)/(.0022+.0016*(1.-d)),2.));
  col=mix(col,lc,clamp(e,0.,1.));
 }
 col+=vec3(.2,.3,.9)*uBass*.06*(1.-st.y);
 col+=(h(gl_FragCoord.xy+fract(uT)*91.)-.5)*(.03+uHigh*.03)*uGrain;
 gl_FragColor=vec4(clamp(col,0.,1.),1.);
}`;

export const WaveFS = `precision highp float;
uniform vec2 uRes;uniform float uT,uBass,uMid,uHigh,uGrain,uEnv,uSeed,uBeat,uLvl;uniform sampler2D uFFT;
float hs(float x){return fract(sin(x*127.1+311.7)*43758.5453);}
void L(float fam,float c,float s0,float s1,float th,float I,float rk,float id,vec2 q1,vec2 q2,float ev,float bf,float px,inout float acc){
 vec2 q=fam<.5?q1:q2;
 float jit=hs(id*3.1+uSeed*7.13)*.5;
 float vis=smoothstep(rk*.85+jit-.14,rk*.85+jit+.05,ev);
 if(vis<.002) return;
 float d=abs(q.x-c);
 float w=max(th*.22,.5*px);
 float al=q.y;
 float inS=smoothstep(s0-.6*px,s0+.6*px,al)*(1.-smoothstep(s1-.6*px,s1+.6*px,al));
 float body=(1.-smoothstep(w,w+.9*px,d))*inS;
 float dt=fam<.5?al-s1:s0-al;
 float Lt=22.+.9*(s1-s0);
 float tw=w+.02*max(dt,0.)+.4*px;
 float tail=step(0.,dt)*exp(-dt/Lt)*exp(-d*d/(2.*tw*tw));
 float flash=step(2.2,th)*uBeat*exp(-d*d/(w*w*8.+.01))*inS*.35;
 acc+=vis*(body*I*bf+tail*.26*I*bf*(.6+.8*uHigh)+flash);
}
void main(){
 vec2 p=gl_FragCoord.xy/uRes.y;float asp=uRes.x/uRes.y;
 float ix=(p.x-asp*.5)*300.+200.,iy=(1.-p.y)*300.;
 float px=300./uRes.y;
 float R2=.70710678;
 vec2 q1=vec2((ix-iy)*R2,(ix+iy)*R2);
 vec2 q2=vec2((ix+iy)*R2,(ix-iy)*R2);
 float ev=1.25*pow(max(0.01,uEnv),.4);
 float bf=(.3+.7*pow(max(0.01,uEnv),.45))*(1.0+uBass*1.8+uBeat*1.5);
 float acc=0.;
 L(0.,-84.50,325.30,338.90,1.30,0.44,0.97,0.,q1,q2,ev,bf,px,acc);
 L(0.,-84.60,212.30,233.90,1.70,0.46,0.76,1.,q1,q2,ev,bf,px,acc);
 L(0.,-57.10,130.30,216.90,2.30,0.90,0.72,2.,q1,q2,ev,bf,px,acc);
 L(0.,-29.80,306.60,381.60,4.00,0.77,0.79,3.,q1,q2,ev,bf,px,acc);
 L(0.,-29.50,210.90,297.60,4.30,1.00,0.40,4.,q1,q2,ev,bf,px,acc);
 L(0.,-28.40,162.60,186.30,1.70,0.60,0.58,5.,q1,q2,ev,bf,px,acc);
 L(0.,-2.30,299.60,356.60,3.70,1.00,0.62,6.,q1,q2,ev,bf,px,acc);
 L(0.,-0.80,130.30,239.60,4.30,1.00,0.42,7.,q1,q2,ev,bf,px,acc);
 L(0.,-1.60,245.90,261.30,4.30,0.45,0.22,8.,q1,q2,ev,bf,px,acc);
 L(0.,-0.60,276.90,287.90,3.70,0.35,0.34,9.,q1,q2,ev,bf,px,acc);
 L(0.,5.00,211.60,223.30,3.00,0.39,0.22,10.,q1,q2,ev,bf,px,acc);
 L(0.,8.70,213.90,225.30,1.70,0.40,0.19,11.,q1,q2,ev,bf,px,acc);
 L(0.,26.70,221.30,354.60,4.30,1.00,0.32,12.,q1,q2,ev,bf,px,acc);
 L(0.,26.60,362.60,420.60,2.30,0.93,1.01,13.,q1,q2,ev,bf,px,acc);
 L(0.,27.10,101.90,208.90,4.30,1.00,0.57,14.,q1,q2,ev,bf,px,acc);
 L(0.,49.00,269.60,294.30,4.30,1.00,0.31,15.,q1,q2,ev,bf,px,acc);
 L(0.,48.70,302.30,322.30,3.30,0.36,0.50,16.,q1,q2,ev,bf,px,acc);
 L(0.,52.00,222.60,235.90,4.30,1.00,0.17,17.,q1,q2,ev,bf,px,acc);
 L(0.,52.00,298.30,322.30,3.30,0.53,0.49,18.,q1,q2,ev,bf,px,acc);
 L(0.,54.50,330.60,354.90,2.30,0.78,0.70,19.,q1,q2,ev,bf,px,acc);
 L(0.,55.20,299.90,323.90,4.30,0.98,0.51,20.,q1,q2,ev,bf,px,acc);
 L(0.,55.90,130.30,228.60,4.30,1.00,0.45,21.,q1,q2,ev,bf,px,acc);
 L(0.,56.00,241.90,262.90,4.00,1.00,0.20,22.,q1,q2,ev,bf,px,acc);
 L(0.,82.70,370.90,380.90,1.70,0.41,0.97,23.,q1,q2,ev,bf,px,acc);
 L(0.,82.70,326.30,360.60,1.70,0.66,0.78,24.,q1,q2,ev,bf,px,acc);
 L(0.,82.70,193.30,210.90,2.00,0.29,0.44,25.,q1,q2,ev,bf,px,acc);
 L(0.,83.40,243.90,297.30,3.30,0.95,0.42,26.,q1,q2,ev,bf,px,acc);
 L(0.,84.00,219.60,234.90,2.70,0.98,0.38,27.,q1,q2,ev,bf,px,acc);
 L(0.,86.60,244.60,295.30,4.30,1.00,0.44,28.,q1,q2,ev,bf,px,acc);
 L(0.,110.50,354.30,382.90,1.70,0.72,1.02,29.,q1,q2,ev,bf,px,acc);
 L(0.,110.90,299.30,332.90,2.30,0.96,0.75,30.,q1,q2,ev,bf,px,acc);
 L(0.,111.20,132.30,226.60,3.30,1.00,0.69,31.,q1,q2,ev,bf,px,acc);
 L(0.,112.00,241.90,285.30,4.00,1.00,0.58,32.,q1,q2,ev,bf,px,acc);
 L(0.,138.50,139.30,154.30,2.00,0.39,0.96,33.,q1,q2,ev,bf,px,acc);
 L(0.,139.20,271.90,331.60,3.70,1.00,0.85,34.,q1,q2,ev,bf,px,acc);
 L(1.,129.40,-0.30,55.40,2.30,0.93,0.74,35.,q1,q2,ev,bf,px,acc);
 L(1.,129.50,83.40,111.00,1.70,0.54,0.87,36.,q1,q2,ev,bf,px,acc);
 L(1.,129.60,-57.00,-28.60,1.70,0.53,0.88,37.,q1,q2,ev,bf,px,acc);
 L(1.,155.90,-47.00,-5.00,1.70,0.88,0.67,38.,q1,q2,ev,bf,px,acc);
 L(1.,183.50,-72.60,-2.30,3.70,0.79,0.58,39.,q1,q2,ev,bf,px,acc);
 L(1.,184.40,8.00,110.40,4.30,1.00,0.43,40.,q1,q2,ev,bf,px,acc);
 L(1.,199.90,-17.30,-1.60,3.70,0.36,0.37,41.,q1,q2,ev,bf,px,acc);
 L(1.,211.20,-24.00,47.00,4.30,1.00,0.22,42.,q1,q2,ev,bf,px,acc);
 L(1.,212.00,-97.30,-32.30,2.70,0.78,0.65,43.,q1,q2,ev,bf,px,acc);
 L(1.,212.60,141.00,167.70,1.70,0.65,0.86,44.,q1,q2,ev,bf,px,acc);
 L(1.,212.70,63.00,82.00,3.00,0.72,0.35,45.,q1,q2,ev,bf,px,acc);
 L(1.,227.60,41.70,51.70,3.30,0.40,0.15,46.,q1,q2,ev,bf,px,acc);
 L(1.,239.30,31.40,44.70,4.30,0.79,0.07,47.,q1,q2,ev,bf,px,acc);
 L(1.,240.80,64.70,142.40,4.30,1.00,0.50,48.,q1,q2,ev,bf,px,acc);
 L(1.,241.00,-133.60,-64.60,2.70,0.97,0.85,49.,q1,q2,ev,bf,px,acc);
 L(1.,242.00,-49.00,51.70,4.30,1.00,0.18,50.,q1,q2,ev,bf,px,acc);
 L(1.,264.30,-1.30,8.70,4.30,0.40,0.23,51.,q1,q2,ev,bf,px,acc);
 L(1.,264.60,14.70,25.70,4.30,0.51,0.17,52.,q1,q2,ev,bf,px,acc);
 L(1.,268.10,-26.60,-4.00,3.30,1.00,0.34,53.,q1,q2,ev,bf,px,acc);
 L(1.,268.50,63.00,111.70,4.30,1.00,0.44,54.,q1,q2,ev,bf,px,acc);
 L(1.,269.10,-95.00,-33.00,4.00,0.56,0.64,55.,q1,q2,ev,bf,px,acc);
 L(1.,269.50,3.40,41.70,4.30,1.00,0.20,56.,q1,q2,ev,bf,px,acc);
 L(1.,268.60,141.70,163.70,2.00,0.79,0.85,57.,q1,q2,ev,bf,px,acc);
 L(1.,270.50,114.00,138.00,3.70,1.00,0.68,58.,q1,q2,ev,bf,px,acc);
 L(1.,292.30,-57.30,-35.30,2.30,0.36,0.61,59.,q1,q2,ev,bf,px,acc);
 L(1.,296.10,8.00,45.00,3.70,0.95,0.37,60.,q1,q2,ev,bf,px,acc);
 L(1.,296.40,-68.00,-5.00,4.30,1.00,0.57,61.,q1,q2,ev,bf,px,acc);
 L(1.,297.30,59.40,167.70,3.30,0.99,0.68,62.,q1,q2,ev,bf,px,acc);
 L(1.,299.00,-0.60,48.70,3.30,0.79,0.39,63.,q1,q2,ev,bf,px,acc);
 L(1.,325.30,-81.30,-29.00,2.00,0.76,0.79,64.,q1,q2,ev,bf,px,acc);
 L(1.,325.90,31.40,54.40,4.30,1.00,0.58,65.,q1,q2,ev,bf,px,acc);
 L(1.,327.30,-28.00,23.00,3.30,0.80,0.61,66.,q1,q2,ev,bf,px,acc);
 L(1.,352.30,56.00,139.40,2.30,0.97,0.88,67.,q1,q2,ev,bf,px,acc);
 L(1.,353.40,-40.30,-7.00,2.00,0.84,0.83,68.,q1,q2,ev,bf,px,acc);

 float cxn=floor(ix/1.7);
 float r1=hs(cxn*1.3+2.),r2=hs(cxn*2.9+5.);
 float fxs=fract(ix/1.7)-.5;
 float band=exp(-pow((ix-190.)/62.,2.))*step(.3,r1);
 float fall=exp(-iy/(35.+95.*r2));
 float strk=band*r1*fall*(.18+.45*r2)*exp(-fxs*fxs*10.)*(.3+.7*uEnv)*(1.0+uBass*2.0+uBeat*2.5)*(.55+.9*uHigh);
 acc+=strk;
 gl_FragColor=vec4(vec3(clamp(acc,0.,1.)),1.);
}`;
