/** Solar Ring — a matte poster disc with a hot orange rim. */
export const FRAGMENT = `precision highp float;
uniform vec2 uRes;uniform float uT,uBass,uMid,uBeat;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
void main(){
  vec2 uv=gl_FragCoord.xy/uRes;
  vec2 p=(uv-.5)*vec2(uRes.x/uRes.y,1.);
  float r=length(p);
  vec3 paper=mix(vec3(.16,.10,.10),vec3(.34,.22,.19),noise(uv*vec2(uRes.x/uRes.y,1.)*3.2));
  paper+=vec3(.02)*sin(uv.y*900.);
  float R=.30+uBeat*.006;
  vec3 col=paper;
  float body=smoothstep(R+.004,R-.004,r)*(1.-smoothstep(.0,.02,abs(r-.0)));
  // paper grain over everything
  col+=(hash(gl_FragCoord.xy*1.3+uT)-.5)*.05;
  float disc=smoothstep(R,R-.003,r);
  vec3 pink=mix(vec3(.98,.35,.66),vec3(1.,.52,.78),smoothstep(0.,R,r*.9));
  vec3 orange=vec3(1.,.5,.12);
  float rim=smoothstep(R-.026,R-.014,r)*disc;
  vec3 c=mix(pink,orange,rim);
  // diagonal shade across the face
  float sh=clamp(dot(normalize(p+1e-5),normalize(vec2(-.5,.8)))*.5+.5,0.,1.);
  c*=mix(.72,1.04,sh);
  // soft inner shadow arc
  c*=1.-.14*smoothstep(.05,.24,abs(r-(R-.05)))*smoothstep(.2,.9,uv.y);
  c+=vec3(.18,.1,.04)*(1.-disc)*0.0;
  col=mix(col,c,disc*1.);
  // cast shadow to lower-left
  float d=length(p-vec2(-.035,-.045));
  col*=1.-.35*smoothstep(R+.02,R-.02,d)* (1.-disc*0.0)*step(.0,d);
  col*=1.-.18*smoothstep(.0,.6,r);
  gl_FragColor=vec4(col,1.);
}`;
