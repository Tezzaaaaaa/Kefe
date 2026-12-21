export const FRAGMENT = `precision highp float;uniform vec2 R;uniform float T,B,M,H,D;
float h(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+vec2(17.1,9.2);a*=.5;}return s;}
void main(){
 vec2 f=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y);float sp=D,rh=sp*.866;
 float row=floor(f.y/rh),off=mod(row,2.)*.5*sp,col=floor((f.x-off)/sp);
 vec2 c=vec2((col+.5)*sp+off,(row+.5)*rh);float d=length(f-c);
 vec2 u=c/R;float t=T*.45;
 float v=.5+.5*sin(u.x*4.2+t+1.6*sin(u.y*3.1-t*.7));
 v*=.55+.45*sin(u.y*2.7-t*.55+1.3*sin(u.x*2.3+t*.4)+M*1.5);
 v=smoothstep(.06,.8,v*1.35);
 v=v*(.75+.55*B)+.35*H*(h(c+floor(T*9.))-.5);
 float r=sp*(.165+.035*B*v);
 float a=smoothstep(r+.8,r-.8,d);
 float tone=.1+.62*clamp(v,0.,1.5);
 gl_FragColor=vec4(mix(vec3(.082),vec3(tone),a),1.);}`;
