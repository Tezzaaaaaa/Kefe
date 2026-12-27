export const FRAGMENT = `precision highp float;varying vec2 uv;uniform sampler2D img;uniform vec2 res,src;uniform float time,bass,mid,treble,react,opacity,style;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=noise(p)*a;p=p*2.03+vec2(7.1,3.7);a*=.5;}return v;}
vec2 fit(vec2 q){float ca=res.x/res.y,ia=src.x/src.y;if(ca>ia)q.y=(q.y-.5)*ia/ca+.5;else q.x=(q.x-.5)*ca/ia+.5;return q;}
void main(){
 vec2 q=fit(uv),p=(q-.5)*vec2(res.x/res.y,1.);float b=bass*react;
 float n1=fbm(p*3.2+vec2(time*.09,-time*.06)),n2=fbm(p*6.0-vec2(time*.07,time*.11));
 vec2 grad=vec2(fbm(p*3.2+vec2(.01,time*.09))-n1,fbm(p*3.2+vec2(time*.09,.01))-n1);
 float h=0.;vec2 ripple=vec2(0.);
 if(style<.5){
   float field=fbm(p*2.2+vec2(time*.10,-time*.08));
   h=field*.48+sin(p.x*5.+field*5.-time*.7)*.08;
   ripple=grad*(.055+b*.19)+vec2(sin(p.y*8.+time)*.012,cos(p.x*7.-time)*.012);
   h+=sin(p.x*3.0+p.y*2.0-time*1.2)*(.025+b*.12);
 }else if(style<1.5){
   vec2 c1=vec2(sin(time*.23)*.28,cos(time*.19)*.2),c2=vec2(cos(time*.17+1.3)*.24,sin(time*.21+2.)*.22);
   float d1=length(p-c1),d2=length(p-c2);
   float w1=sin(d1*(24.+b*7.)-time*(1.8+b*5.))*exp(-d1*1.2);
   float w2=sin(d2*(21.+b*6.)-time*(1.5+b*4.))*exp(-d2*1.1);
   h=(w1+w2)*(.11+b*.23)+n1*.025;
   ripple=vec2(w1-w2,w2+w1)*(.035+b*.12)+grad*.025;
 }else{
   vec2 cell=fract((p+vec2(.5))*vec2(18.,12.))-.5;
   float rad=length(cell);
   float vib=sin(rad*35.-time*(3.+bass*14.))*exp(-rad*3.);
   float cone=sin(length(p-vec2(0.,-.05))*18.-time*(2.+bass*10.));
   h=vib*(.08+b*.3)+cone*(.025+b*.14)+n2*.025;
   ripple=normalize(cell+vec2(.001))*(vib*.035+b*vib*.12)+grad*.02;
 }
 ripple+=vec2(sin(p.y*5.+time*.7),cos(p.x*6.-time*.6))*(.008+mid*react*.025);
 vec2 texuv=clamp(q+ripple,vec2(.002),vec2(.998));
 vec2 chroma=ripple*(.18+treble*.15);
 vec3 col=vec3(texture2D(img,clamp(texuv-chroma,vec2(.002),vec2(.998))).r,texture2D(img,texuv).g,texture2D(img,clamp(texuv+chroma,vec2(.002),vec2(.998))).b);
 vec3 norm=normalize(vec3(-ripple*16.,1.));
 vec3 l1=normalize(vec3(-.5,.65,.8)),l2=normalize(vec3(.7,-.3,.6));
 float spec=pow(max(dot(norm,l1),0.),36.)*.7+pow(max(dot(norm,l2),0.),58.)*.45;
 float fres=pow(1.-max(norm.z,0.),3.);
 float edge=pow(abs(sin(h*18.+time*.2)),12.)*(.08+b*.22);
 col=mix(col,col*vec3(.78,.9,1.)+vec3(.25,.55,.85)*.15,fres*.38);
 col+=vec3(.68,.88,1.)*(spec*.45+edge)+vec3(.38,.12,.72)*fres*.12;
 col+=vec3(.8,.94,1.)*clamp(length(ripple)*2.,0.,.25)*(.2+treble*.3);
 gl_FragColor=vec4(clamp(col,0.,1.),opacity);
}`;
