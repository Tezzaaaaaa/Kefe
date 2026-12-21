export const FRAGMENT = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes;
uniform float uUnit,uDpr,uT,uExp,uSwirl,uWarp,uScale,uSharp,uGlow,uGrain;
uniform vec3 uP[6];
uniform vec3 uCol[6];
uniform vec3 uOrb;
uniform vec3 uOrbCol;
float hash(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
vec2 warp(vec2 q,float t,float a){
q+=a*vec2(sin(q.y*1.9+t*.37)+.6*sin(q.y*3.7-t*.29+1.7),sin(q.x*1.7-t*.33+2.1)+.6*sin(q.x*3.3+t*.23));
q+=a*.6*vec2(sin(q.y*2.7-t*.21+.5),sin(q.x*2.3+t*.27+4.));return q;}
vec2 twist(vec2 q,float k,float t){float r=length(q);float a=k*exp(-r*r*.45)+.12*sin(t*.2+r*3.);float c=cos(a),s=sin(a);return vec2(c*q.x+s*q.y,-s*q.x+c*q.y);}
void main(){vec2 px=gl_FragCoord.xy;vec2 p=(px-.5*uRes)/uUnit;float t=uT;vec2 q=warp(twist(p*uScale,uSwirl,t),t,uWarp);
vec3 acc=vec3(0.);float ws=0.;for(int i=0;i<6;i++){vec2 d=q-uP[i].xy;float w=uP[i].z/pow(dot(d,d)+.06,uSharp);acc+=w*uCol[i];ws+=w;}
vec3 col=acc/ws;vec2 od=(q-uOrb.xy)/uOrb.z;col+=uOrbCol*uGlow*exp(-dot(od,od)*1.1);
float l0=dot(col,vec3(.2126,.7152,.0722));col=mix(vec3(l0),col,1.1)*uExp;col=mix(col,col*col*(3.-2.*col),.35);
vec2 gp=floor(px/max(uDpr,1.));float g=hash(gp)+hash(gp+17.3)-1.;vec3 gc=vec3(g)+(vec3(hash(gp+3.1),hash(gp+9.7),hash(gp+5.5))-.5)*.5;
float lum=dot(col,vec3(.3,.59,.11));col+=gc*uGrain*(.035+.05*(1.-abs(lum-.45)*1.3));gl_FragColor=vec4(clamp(col,0.,1.),1.);}`;
