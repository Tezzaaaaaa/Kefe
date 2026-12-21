export const FRAGMENT = `precision highp float;
uniform vec2 R;uniform float T,H,M,F;
#define A (R.x/R.y)
vec3 hsl(float h,float s,float l){vec3 k=mod(vec3(0.,8.,4.)+h*12.,12.);float a=s*min(l,1.-l);return l-a*max(vec3(-1.),min(min(k-3.,9.-k),vec3(1.)));}
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*noise(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return v;}
float fbm4(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*noise(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return v;}
float hf(vec2 p,float t){vec2 w=vec2(fbm4(p+t),fbm4(p+vec2(5.2,1.3)-t));return fbm4(p+2.*w+vec2(t*.5,0.));}
vec3 scene(vec2 uv){
 vec3 c0=hsl(H,.78,.52),c1=hsl(H+.11,.72,.50),c2=hsl(H-.11,.76,.56),c3=hsl(H+.5,.62,.44),c4=hsl(H+.3,.75,.62);
 vec3 col=vec3(0.);
 if(M<.5){
  vec2 g=(uv-.5)*vec2(A,1.);float t=T*.14;
  float a=1.1*exp(-dot(g,g)*2.2)*sin(t*.9+.6);
  g=mat2(cos(a),-sin(a),sin(a),cos(a))*g;
  for(int i=1;i<4;i++){float fi=float(i);g.x+=.17/fi*sin(fi*2.3*g.y+t*(1.+.3*fi)+fi);g.y+=.17/fi*cos(fi*2.1*g.x+t*(1.+.25*fi)+fi*2.);}
  vec3 acc=vec3(0.);float ws=0.;
  for(int i=0;i<5;i++){float fi=float(i);
   vec2 c=vec2(A*.5*sin(t*(.6+.11*fi)+fi*1.9),.5*cos(t*(.5+.09*fi)+fi*2.7));
   vec2 d=g-c;float w=1./pow(dot(d,d)+.004,1.6);
   vec3 pc=fi<.5?hsl(H+.62,.55,.10):(fi<1.5?c0:(fi<2.5?c2:(fi<3.5?c4:c1)));
   acc+=pc*w;ws+=w;}
  col=acc/ws;
 }else if(M<1.5){
  col=mix(hsl(H+.55,.55,.10),hsl(H+.6,.6,.015),uv.y);
  float x=uv.x*A,t=T*.6;
  for(int i=0;i<4;i++){float fi=float(i);
   float y0=.5+.12*sin(x*1.6+t*.35+fi*1.7)+.08*sin(x*3.1-t*.5+fi*2.9)+.14*(fbm(vec2(x*.8+fi*5.,t*.12))-.5);
   float d=uv.y-y0;
   float fall=d>0.?exp(-d*7.):exp(-d*d*220.);
   float rays=.5+.5*noise(vec2(x*16.+fi*9.,t*.4+fi));
   vec3 ac=fi<.5?c0:(fi<1.5?c4:(fi<2.5?c1:c2));
   col+=ac*fall*rays*.62;}
  vec2 sp=floor(uv*R/2.);float s=step(.9985,hash(sp));
  col+=s*(.4+.6*sin(T*2.+hash(sp+3.)*30.))*.7*(1.-uv.y*.5);
 }else if(M<2.5){
  vec2 p=(uv-.5)*vec2(A,1.)*2.2;float t=T*.1;
  vec2 q=vec2(fbm(p+t),fbm(p+vec2(5.2,1.3)-t));
  vec2 r=vec2(fbm(p+3.*q+vec2(1.7,9.2)+t*1.3),fbm(p+3.*q+vec2(8.3,2.8)-t));
  float f=fbm(p+3.*r);
  col=mix(hsl(H+.5,.6,.08),c0,clamp(f*f*3.5,0.,1.));
  col=mix(col,c1,clamp(length(q),0.,1.)*.8);
  col=mix(col,c4,clamp(r.x*r.x,0.,1.)*.7);
  col*=2.*(f*f*f+.6*f*f+.5*f);
 }else{
  vec2 p=(uv-.5)*vec2(A,1.);float t=T*.2;
  vec3 bg=mix(hsl(H+.62,.55,.05),hsl(H+.5,.6,.14),uv.y);
  for(int i=0;i<7;i++){float fi=float(i);
   float a=(fi-3.)*.2+.35*sin(t*.5+fi*.9)+t*.12;
   vec2 q=mat2(cos(a),-sin(a),sin(a),cos(a))*p;
   float off=(fi-3.)*.2+.12*sin(t+fi*1.7);
   float w=.085+.03*sin(t*.7+fi*2.3);
   float dx=abs(q.x-off);
   float m=smoothstep(w,w*.35,dx);
   vec3 pc=mix(mix(c3,c0,fi/6.),c4,smoothstep(-.5,.6,q.y));
   bg=mix(bg,pc,m*.55);bg+=pc*m*.18;
   bg+=mix(c4,vec3(1.),.5)*exp(-abs(dx-w)*60.)*.22;}
  col=bg;
 }
 return col;}
void main(){
 vec2 uv=gl_FragCoord.xy/R;vec3 col;
 if(F>2.5){vec2 d=(uv-.5)*.014;col=vec3(scene(uv+d).r,scene(uv).g,scene(uv-d).b);col+=pow(max(col,0.),vec3(2.2))*.8;col=1.-exp(-col*1.35);}
 else col=scene(uv);
 if(F>.5&&F<1.5){float g=hash(gl_FragCoord.xy+fract(T)*97.)-.5;float l=dot(col,vec3(.333));col=(col-.5)*1.1+.5;col+=g*.24*(.35+l);}
 if(F>1.5&&F<2.5){float l=dot(col,vec3(.299,.587,.114));vec3 ir=.5+.5*cos(6.2832*(l*1.6+uv.x*.35+vec3(0.,.33,.67)+T*.02));col=mix(col,col*.35+ir*.8*(.3+l),.62);}
 gl_FragColor=vec4(clamp(col,0.,1.),1.);}`;