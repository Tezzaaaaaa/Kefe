export const FRAGMENT = `precision highp float;
uniform vec2 R;uniform float T,Bloom,En,Bass,Hi,Kick;uniform float Sp[8];
uniform vec3 P0,P1,P2,P3,P4,P5;

float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;mat2 m=mat2(.8,-.6,.6,.8);for(int i=0;i<4;i++){s+=a*vn(p);p=m*p*2.03+11.7;a*=.5;}return s;}
vec3 aces(vec3 x){return (x*(2.51*x+.03))/(x*(2.43*x+.59)+.14);}
float field(vec2 p,float t,float asp){
  float F=0.;
  for(int i=0;i<7;i++){
    float fi=float(i);
    vec2 c=vec2(sin(t*.17+fi*2.39)*.62+cos(t*.11*(fi+1.)+fi)*.18,cos(t*.13+fi*1.71)*.34+sin(t*.19+fi*.7)*.14);
    c+=vec2(vn(vec2(fi*7.3,t*.08))-.5,vn(vec2(fi*5.1+9.,t*.07))-.5)*.2;
    c.x*=asp*.5;
    float r=(.12+.05*fract(fi*.37+.1))*(1.+.85*Sp[i]+Bass*.32+Kick*.16)*1.75;
    vec2 d=p-c;float q=max(1.-dot(d,d)/(r*r),0.);F+=q*q*q*1.12;
  }
  return F;
}
vec3 ramp(float x){
  vec3 c=P0;
  c=mix(c,P1,smoothstep(.03,.22,x));
  c=mix(c,P2,smoothstep(.18,.45,x));
  c=mix(c,P3,smoothstep(.40,.75,x));
  c=mix(c,P4,smoothstep(.70,1.15,x));
  c=mix(c,P5,smoothstep(1.10,1.9,x));
  return c;
}
void main(){
  vec2 fc=gl_FragCoord.xy;vec2 uv=fc/R;float asp=R.x/R.y;
  vec2 p=(uv-.5)*vec2(asp,1.);
  float t=T;
  p+=.10*vec2(fbm(p*1.6+t*.10)-.5,fbm(p*1.6+9.-t*.12)-.5)*(1.+En*.8);
  float F=field(p,t,asp);
  float x=F*(.9+Bloom*.45);
  float dens=smoothstep(.3,1.05,x);
  float cur=.88+.12*sin(p.x*15.+fbm(vec2(p.x*5.,t*.2))*6.+x*2.);
  x*=1.-.18*dens*(1.-cur);
  vec3 col=ramp(x);
  /* surface sheen */
  float e=.006;
  vec2 g=vec2(field(p+vec2(e,0.),t,asp)-field(p-vec2(e,0.),t,asp),field(p+vec2(0.,e),t,asp)-field(p-vec2(0.,e),t,asp))/(2.*e);
  g/=(F+.35);
  vec3 nrm=normalize(vec3(-g*.35,1.));
  float sh=pow(max(dot(nrm,normalize(vec3(-.35,.55,.75))),0.),34.);
  col+=sh*.2*smoothstep(.5,1.25,x)*vec3(1.,.92,.85);
  /* iridescent contour light, treble-driven */
  float bd=.5+.5*sin(x*9.-t*.8-Bass*2.5);
  vec3 irid=.5+.5*cos(6.28318*(x*.28+vec3(0.,.33,.67)+t*.03));
  col+=pow(bd,8.)*irid*(.05+Hi*.22)*smoothstep(.35,1.,x);
  /* core bloom */
  col+=P5*pow(smoothstep(.95,2.2,x),2.)*(.08+.16*Bloom)*(1.+.35*Hi);
  col+=P2*Bass*.06*exp(-pow(length(p)/1.15,2.));
  /* star dust behind the field */
  vec2 sp=floor(fc/2.);float sd=step(.9972,h21(sp));
  col+=sd*(.45+.55*sin(t*2.2+h21(sp+31.)*44.))*(.25+.65*Hi)*smoothstep(.5,.0,x)*.6;
  /* vignette, filmic tone, fine grain */
  vec2 vv=(uv-.5)*vec2(1.06,1.);
  col*=1.-.4*dot(vv,vv);
  col=aces(clamp(col*(1.06+.1*En),0.,8.));
  float gr=(h21(fc+fract(t)*57.)-.5);
  col+=gr*.018+(h21(fc*1.3)-.5)/255.;
  gl_FragColor=vec4(clamp(col,0.,1.),1.);
}
`;
