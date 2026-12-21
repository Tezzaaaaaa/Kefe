/** Glass Lens — reeded/fluted glass refraction over the stage source. */
export const FRAGMENT = String.raw`precision highp float;
varying vec2 v_uv;
uniform sampler2D uImg;
uniform vec2 uRes,uSiz;
uniform int uMod;
uniform float uCel,uRel,uDep,uAng,uDis,uShe,uGrn,uTim,uMot;
mat2 rot(float a){float s=sin(a),c=cos(a);return mat2(c,-s,s,c);}
vec2 fit(vec2 uv){float ca=uRes.x/uRes.y,ia=uSiz.x/uSiz.y;vec2 s=vec2(1.);if(ca>ia)s.y=ia/ca;else s.x=ca/ia;return(uv-.5)*s+.5;}
float sdB(vec2 p,vec2 b,float r){vec2 d=abs(p)-b+r;return min(max(d.x,d.y),0.)+length(max(d,0.))-r;}
vec2 mv(vec2 uv,float t){vec2 c=uv-.5;float M=uMot;float bz=(sin(t*.62)*.55+sin(t*.29+1.7)*.3+sin(t*1.13+.4)*.15)*.12*M;float B=0.,P=0.;
if(uMod==0){c=rot(t*.08)*c;c.x+=sin(t*.36)*.025*M;c.y+=cos(t*.31)*.022*M;B=.22;P=.3;}
else if(uMod==1){c=rot(t*.06)*c;c.x+=sin(t*.33)*.035*M;c.y+=cos(t*.27)*.035*M;B=.2;P=.28;}
else if(uMod==2){float r=length(c);c*=1.+sin(r*14.-t*2.8)*.028*M;B=.26;P=.38;}
else if(uMod==3){c.x+=sin(t*.42+c.y*3.)*.012*M;c.y+=cos(t*.35+c.x*3.)*.012*M;c=rot(sin(t*.12)*.12*M)*c;B=.12;P=.16;}
else if(uMod==4){c.x+=sin(t*.48)*.055*M;c.y+=sin(t*.48+1.5707)*.055*M;c=rot(sin(t*.7)*.15*M)*c;B=.1;P=.24;}
else{c.y+=sin(t*.95)*.055*M;c.x+=cos(t*.62)*.045*M;c=rot(sin(t*.28)*.35*M)*c;B=.2;P=.15;}
c/=max(1.,1.12+bz);
if(uMod==0){c.x+=sin(t*42.)*M*.006;c.y+=cos(t*38.)*M*.006;}else if(uMod==1)c.x+=sin(t*44.)*M*.005;else if(uMod==2)c*=1.+sin(length(c)*55.+t*5.)*M*.008;else if(uMod==3)c.x+=sin(t*36.+c.y*3.)*M*.007;else if(uMod==4)c.y+=cos(t*50.)*M*.01;else c.y+=sin(c.x*8.+t*3.)*M*.008;return c+.5;}
float surfaceHeight(vec2 uv){
float a=radians(uAng);vec2 p=rot(a)*(uv-.5);float fp=max(2.,uSiz.x/max(1.,uCel));
float h=0.;
if(uMod==0){vec2 q=vec2(p.x*fp,p.y*fp*1.1547);q.x+=mod(floor(q.y),2.)*.5;vec2 g=fract(q)-.5;float d=max(abs(g.y),abs(g.x)*.8660254+abs(g.y)*.5);float facet=1.-smoothstep(.18,.48,d);float ridge=1.-smoothstep(.015,.065,abs(d-.29));h=facet*.78+ridge*.22;h+=.035*sin((g.x-g.y)*18.+uTim*.2);}
else if(uMod==1){h=.5;}
else if(uMod==2){vec2 g=fract(p*fp)-.5;float edge=max(abs(g.x),abs(g.y));h=1.-smoothstep(.29,.49,edge);h-=.22*smoothstep(.25,.49,edge);}
else if(uMod==3){float scale=max(3.,fp*.72);vec2 g=p*scale;float etched=sin(g.x*2.1+sin(g.y*1.3)*.7)*.42+cos(g.y*2.6-g.x*.8)*.34;float micro=sin(g.x*17.+sin(g.y*11.)*1.7)*cos(g.y*15.-g.x*9.);h=etched*.42+micro*(uGrn/200.)*.12;h+=.025*sin(g.x*31.+g.y*23.)*(uGrn/200.);}
else if(uMod==4){float x=p.x*fp*3.1415926;float z=p.y*fp*3.1415926;h=sin(x+sin(z)*.8);h*=.72+.28*cos(z*.5);}
else{float x=p.x*fp*6.2831853;float z=p.y*fp*6.2831853;h=sin(x+sin(z+uTim*.12)*.8+uTim*.18)*.7+cos(z-x*.45-uTim*.14)*.3;}
h+=(sin(uv.x*37.+uTim*1.6)+cos(uv.y*31.-uTim*1.2))*.012;
return h;}
void main(){
vec2 base=fit(v_uv);float a=radians(uAng);float eps=max(.0018,2.5/max(uRes.x,uRes.y));
float h=surfaceHeight(base);
float hx=surfaceHeight(base+vec2(eps,0.))-surfaceHeight(base-vec2(eps,0.));
float hy=surfaceHeight(base+vec2(0.,eps))-surfaceHeight(base-vec2(0.,eps));
vec2 grad=vec2(hx,hy)/(2.*eps);
vec2 n2=rot(-a)*(-grad*.032*(uRel/100.));
n2+=vec2(sin(uTim*.7+base.y*9.),cos(uTim*.53+base.x*8.))*.006*uMot;
n2=clamp(n2,vec2(-1.4),vec2(1.4));
vec3 normal=normalize(vec3(n2,1.));
vec2 warped=mv(base,uTim);
float thickness=.82+clamp(h,0.,1.)*.36;
float depth=uDep*.00048*thickness;
vec2 refractUV=warped+n2*depth;
float reedG=0.;vec2 reedDelta=vec2(0.);
if(uMod==1){float fpr=max(2.,uSiz.x/max(1.,uCel));vec2 pr=rot(a)*(base-.5);float xr=pr.x*fpr;float id=floor(xr);reedG=fract(xr)-.5;float k=mix(.85,.08,clamp(uDep/200.,0.,1.));float lens=reedG*k+sin(reedG*3.1415926)*.06*(uRel/150.);float xs=(id+.5+lens)/fpr;reedDelta=rot(-a)*vec2(xs-pr.x,0.);refractUV=warped+reedDelta+n2*depth*.15;}
float da=uDis*.00012*(.72+clamp(h,0.,1.)*.42);
vec2 split=uMod==1?reedDelta*(uDis*.0045):n2*da;
vec3 col;
float frost=uMod==3?clamp(uRel/300.,0.,1.)*.48:0.;
vec3 sharpR=texture2D(uImg,refractUV-split).rgb;
vec3 sharpG=texture2D(uImg,refractUV).rgb;
vec3 sharpB=texture2D(uImg,refractUV+split).rgb;
if(uMod==3){vec2 blurStep=(vec2(1.)/max(uSiz,vec2(1.)))*(2.+uGrn*.04);vec3 softR=(sharpR+texture2D(uImg,refractUV-split+vec2(blurStep.x,0.)).rgb+texture2D(uImg,refractUV-split-vec2(blurStep.x,0.)).rgb+texture2D(uImg,refractUV-split+vec2(0.,blurStep.y)).rgb+texture2D(uImg,refractUV-split-vec2(0.,blurStep.y)).rgb)/5.;vec3 softG=(sharpG+texture2D(uImg,refractUV+vec2(blurStep.x,0.)).rgb+texture2D(uImg,refractUV-vec2(blurStep.x,0.)).rgb+texture2D(uImg,refractUV+vec2(0.,blurStep.y)).rgb+texture2D(uImg,refractUV-vec2(0.,blurStep.y)).rgb)/5.;vec3 softB=(sharpB+texture2D(uImg,refractUV+split+vec2(blurStep.x,0.)).rgb+texture2D(uImg,refractUV+split-vec2(blurStep.x,0.)).rgb+texture2D(uImg,refractUV+split+vec2(0.,blurStep.y)).rgb+texture2D(uImg,refractUV+split-vec2(0.,blurStep.y)).rgb)/5.;sharpR=mix(sharpR,softR,frost);sharpG=mix(sharpG,softG,frost);sharpB=mix(sharpB,softB,frost);}
col=vec3(sharpR.r,sharpG.g,sharpB.b);
vec3 lightA=normalize(vec3(-.48,.62,.62));
vec3 lightB=normalize(vec3(.72,-.32,.61));
float specA=pow(max(dot(normal,lightA),0.),22.);
float specB=pow(max(dot(normal,lightB),0.),38.);
float fresnel=pow(1.-clamp(normal.z,0.,1.),3.);
float bevel=clamp(length(n2)*.72,0.,1.);
float sheen=clamp(uShe*.006,0.,1.2);
vec3 reflection=mix(vec3(.68,.84,1.),vec3(1.,.76,.54),clamp(base.y+.25,0.,1.));
col=mix(col,col*vec3(.82,.91,1.)+reflection*.08,fresnel*.62);
col+=reflection*(specA*.44+specB*.3)*(.35+sheen);
col+=vec3(.72,.9,1.)*bevel*sheen*.045;
col*=1.-fresnel*.12;
col=pow(max(col,vec3(0.)),vec3(.96));
if(uMod==1){float face=1.-smoothstep(-.5,.5,reedG);float lit=mix(.62,1.12,pow(face,.8));col*=mix(1.,lit,clamp(uRel/200.,0.,1.));float gap=smoothstep(.40,.5,abs(reedG));col*=1.-gap*.55;col+=reflection*smoothstep(.0,.12,.5-abs(reedG+.28))*clamp(uShe*.004,0.,.6)*.22;}
float vignette=1.-length((v_uv-.5)*1.15)*.18;
col*=vignette;
float pulse=.5+.5*sin(uTim*.8);
col+=reflection*(specA+specB)*pulse*.025;
gl_FragColor=vec4(clamp(col,0.,1.),1.);
}`;
