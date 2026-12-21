export const FRAGMENT = `precision highp float;uniform vec2 R;uniform float T,B,M,H,D;
float h(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+vec2(17.1,9.2);a*=.5;}return s;}
vec2 fl(vec2 p,float t){float a=(vn(p*.9+vec2(0.,t))*.62+vn(p*1.9-vec2(t*.6,3.))*.3+vn(p*4.1+vec2(5.,t))*.08-.5)*3.6+2.1;return vec2(cos(a),sin(a));}
void main(){
 float mn=min(R.x,R.y);vec2 uv=(gl_FragCoord.xy-.5*R)/mn;float t=T*.07;
 vec2 p=uv*D+vec2(3.1,1.7);
 float K=mn/D/2.2,st=2.4*D/mn,acc=0.,ws=0.;
 for(int s=0;s<2;s++){vec2 q=p;float dr=s==0?1.:-1.;
  for(int i=0;i<18;i++){q+=dr*fl(q,t)*st;float w=1.-float(i)/18.;acc+=h(floor(q*K))*w;ws+=w;}}
 float l=clamp((acc/ws-.5)*3.2+.5,0.,1.);
 vec2 w=vec2(fbm(p*1.2+t*.8),fbm(p*1.2+7.3-t*.6));
 float r=fbm(p*.95+w*1.5+vec2(0.,t*.5));
 float rg=clamp(1.-abs((r-.5)*6.5),0.,1.);
 float m=pow(rg,3.6)*(1.+.55*B+.2*M);
 float c=(.01+.17*pow(rg,1.8)+.9*m)*mix(.3,1.25,l);
 c*=1.+.3*H*(h(floor(gl_FragCoord.xy*.5)+floor(T*24.))-.5)*m;
 gl_FragColor=vec4(vec3(pow(clamp(c,0.,1.),.92)),1.);}`;
