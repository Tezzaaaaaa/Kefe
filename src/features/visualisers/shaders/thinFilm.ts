export const FRAGMENT = `#extension GL_OES_standard_derivatives : enable
precision highp float;
uniform vec2 R;uniform float T,B,K,Bands,Grain,Frame,Px,Pal,Bloom;uniform float Sp[8];

float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;mat2 m=mat2(.8,-.6,.6,.8);for(int i=0;i<4;i++){s+=a*vn(p);p=m*p*2.03+11.7;a*=.5;}return s;}
vec3 cosPal(float s,vec3 ph){return .5+.5*cos(6.28318*(s+ph));}
vec3 film(float s,float pal){
  if(pal<.5){
    vec3 c0=vec3(.12,.07,.36),c1=vec3(.34,.30,.98),c2=vec3(.92,.30,.84),c3=vec3(1.,.58,.92),c4=vec3(1.,.78,.22),c5=vec3(.96,.46,.2);
    vec3 c=mix(c0,c1,smoothstep(0.,.14,s));
    c=mix(c,c2,smoothstep(.14,.34,s));
    c=mix(c,c3,smoothstep(.34,.6,s));
    c=mix(c,c4,smoothstep(.72,.86,s));
    c=mix(c,c5,smoothstep(.86,.93,s));
    return mix(c,c0,smoothstep(.93,1.,s));
  }
  if(pal<1.5){ /* oil slick */
    vec3 c=cosPal(s,vec3(.0,.33,.67));c=pow(c,vec3(1.35));
    return mix(vec3(.02,.05,.07),c*1.15,smoothstep(.0,.12,s)*(1.-.5*smoothstep(.9,1.,s)));
  }
  /* pearl */
  vec3 c=cosPal(s*1.0,vec3(.05,.38,.72));
  return mix(vec3(.96,.94,.99),c,.55);
}
float height(vec2 p,float t,float w){
  vec2 q=vec2(fbm(p*.9+vec2(0.,t*.55)),fbm(p*.9+vec2(5.2,1.3)-t*.4));
  vec2 r=vec2(fbm(p*1.1+2.*q+vec2(1.7,9.2)+t*.30),fbm(p*1.1+2.*q+vec2(8.3,2.8)-t*.26));
  return fbm(p*.85+w*r+vec2(t*.15,-t*.1));
}
void main(){
  vec2 fc=gl_FragCoord.xy;vec2 uv=fc/R;float asp=R.x/R.y;
  vec2 p=(uv-.5)*vec2(asp,1.)*1.45;
  float t=T;
  float h=height(p,t,1.25+B*.9);
  float th=h*Bands+B*.8+K*.3;
  /* sound ripples: each band drops a pulse into the film */
  float rip=0.;
  for(int i=0;i<8;i++){
    float fi=float(i);
    vec2 c=vec2(sin(fi*2.399+t*.07)*.8*asp*.5,cos(fi*1.713-t*.05)*.38);
    float d=length(p-c);
    rip+=Sp[i]*(exp(-d*d*2.6)*.9+sin(d*10.-t*3.-fi)*.10*exp(-d*1.6));
  }
  th+=rip*1.1;
  float hv=h+rip*.05;
  float void_=smoothstep(.0,.025,hv-.36+fbm(p*2.+t*.2)*.03);
  vec2 gp=floor(fc/Px);
  float n1=h21(gp+fract(t*7.)*91.),n2=h21(gp*1.7+fract(t*5.)*37.);
  float g=(n1-.5)*Grain/100.;
  float s=fract(th+g*.09);
  vec3 col=film(s,Pal);
  float lite=1.;
  col*=mix(.55,1.,smoothstep(.0,.07,s));
  /* specular sheen from the film surface normal */
  #ifdef GL_OES_standard_derivatives
  vec2 gr=vec2(dFdx(th),dFdy(th));
  float nl=clamp(dot(normalize(vec3(-gr*1.6,1.)),normalize(vec3(-.4,.6,.7))),0.,1.);
  col+=pow(nl,22.)*.16*Bloom;
  col*=.9+.2*nl;
  #endif
  col+=(vec3(n1,n2,h21(gp+3.1))-.5)*Grain/100.*.30;
  vec3 voidC=Pal<.5?vec3(.07,.035,.10):(Pal<1.5?vec3(.015,.03,.04):vec3(.99,.97,1.));
  voidC+=(n1-.5)*.05;
  float rim=smoothstep(.0,.02,hv-.36)*(1.-smoothstep(.02,.05,hv-.36));
  col=mix(voidC,col,void_);
  col=mix(col,vec3(1.,.78,.2),rim*.5*void_*step(Pal,.5));
  if(Frame>.5){
    vec2 m=min(fc,R-fc)/min(R.x,R.y);float d=min(m.x,m.y);
    float fr=1.-smoothstep(.014,.026,d);
    vec3 fcol=(Pal<2.?vec3(.10,.06,.12):vec3(.85,.82,.9))+(n1-.5)*.08;
    col=mix(col,fcol,fr);
    float ln=smoothstep(.0,.004,d)*(1.-smoothstep(.004,.009,d));
    col=mix(col,mix(vec3(.55,.42,.75),vec3(.95,.55,.45),n2),ln*.7*(n1>.35?1.:.4));
  }
  gl_FragColor=vec4(clamp(col,0.,1.),1.);
}
`;
