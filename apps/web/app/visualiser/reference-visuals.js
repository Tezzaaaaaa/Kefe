/* KEFE — three reference-led audio-reactive shader visualisers. */
(function () {
  'use strict';
  if (!window.kefeShaderVis) { console.error('[KEFE Reference Visuals] shader-vis.js must load first.'); return; }
  const common = (id, name, icon, canvasId, fs, defaults, presets) => ({
    id, name, icon, canvasId, opacity: 0.92, maxSide: 1920, fs,
    uniforms: ['R','T','B','M','H','GAIN','SPEED','DETAIL','AUDIO'],
    defaults: { ...defaults, react: 1 },
    presets,
    draw({ gl, loc, cfg, dt, audio, width, height, reducedMotion, advance }) {
      const r = cfg.react, bass = audio[0], mids = (audio[1] + audio[2]) * .5, highs = audio[3];
      const t = advance(dt * cfg.speed * (reducedMotion ? .5 : 1) * (1 + bass * r * .22));
      gl.uniform2f(loc.R, width, height); gl.uniform1f(loc.T, t);
      gl.uniform1f(loc.B, bass * r); gl.uniform1f(loc.M, mids * r); gl.uniform1f(loc.H, highs * r);
      gl.uniform1f(loc.GAIN, cfg.gain); gl.uniform1f(loc.SPEED, cfg.speed); gl.uniform1f(loc.DETAIL, cfg.detail);
      gl.uniform3f(loc.AUDIO, bass * r, mids * r, highs * r);
    },
    buildView({ view, field }) {
      const group = (title, fields) => {
        const g = document.createElement('div'); g.className = 'kefe-visualiser-control-group';
        const h = document.createElement('div'); h.className = 'kefe-label'; h.textContent = title; g.appendChild(h);
        fields.forEach(f => g.appendChild(f)); view.appendChild(g);
      };
      group('Audio response', [field('Audio reactivity','react',0,2,.05,v=>v.toFixed(2)+'×')]);
      group('Appearance', [field('Intensity','gain',.4,2.2,.05,v=>v.toFixed(2)+'×'), field('Motion speed','speed',.05,1.5,.01,v=>v.toFixed(2)+'×'), field('Detail','detail',.4,2,.05,v=>v.toFixed(2)+'×')]);
    },
    _draw({ gl, loc, cfg, dt, audio, width, height, reducedMotion, advance }) {\n      const r = cfg.react, bass = audio[0], mids = (audio[1] + audio[2]) * .5, highs = audio[3];\n      const t = advance(dt * cfg.speed * (reducedMotion ? .5 : 1) * (1 + bass * r * .22));\n      gl.uniform2f(loc.R, width, height); gl.uniform1f(loc.T, t);\n      gl.uniform1f(loc.B, bass * r); gl.uniform1f(loc.M, mids * r); gl.uniform1f(loc.H, highs * r);\n      gl.uniform1f(loc.GAIN, cfg.gain); gl.uniform1f(loc.SPEED, cfg.speed); gl.uniform1f(loc.DETAIL, cfg.detail);\n      gl.uniform3f(loc.AUDIO, bass * r, mids * r, highs * r);\n    }
  });

  const emerald = `
precision highp float;
uniform vec2 R; uniform float T,B,M,H,GAIN,SPEED,DETAIL; uniform vec3 AUDIO;
void main(){
 vec2 uv=gl_FragCoord.xy/R; vec2 p=(uv-.5)*vec2(R.x/R.y,1.0);
 float x=p.x, y=p.y, env=exp(-x*x*1.15);
 vec3 col=vec3(.002,.012,.009);
 for(int i=0;i<7;i++){
  float fi=float(i), phase=fi*.83;
  float wave=sin(x*(2.0+fi*.12)*DETAIL+T*(.48+fi*.035)+phase)*(.075+fi*.009);
  wave+=sin(x*5.0-T*.31+phase)*(.018+M*.025);
  wave+=(B*.075)*sin(x*2.2+T+phase);
  float center=wave+(fi-3.0)*.043;
  float width=.006+(7.0-fi)*.0018+H*.003;
  float d=abs(y-center);
  float line=exp(-d*d/(width*width))*env;
  float halo=exp(-d*d/(width*width*13.0))*env;
  vec3 tint=mix(vec3(.015,.24,.09),vec3(.20,1.0,.49),.35+.65*sin(fi*1.2+T*.18));
  col+=tint*line*(.42+GAIN*.48)+tint*.20*halo;
 }
 col+=vec3(.20,.95,.52)*exp(-abs(y)*45.0)*env*(.05+H*.12);
 gl_FragColor=vec4(clamp(col,0.0,1.0),1.0);
}`;
  const filament = `
precision highp float;
uniform vec2 R; uniform float T,B,M,H,GAIN,SPEED,DETAIL; uniform vec3 AUDIO;
void main(){
 vec2 uv=gl_FragCoord.xy/R; vec2 p=(uv-.5)*vec2(R.x/R.y,1.0);
 float radius=length(p), a=atan(p.y,p.x);
 vec3 col=vec3(.006,.007,.009);
 float ring=radius-.285;
 for(int i=0;i<15;i++){
  float fi=float(i), phase=fi*.419;
  float wobble=sin(a*(2.0+mod(fi,5.0))+T*(.20+fi*.009)+phase)*(.014+M*.018);
  wobble+=sin(a*7.0-T*.13+phase)*(.008+B*.018);
  float r=.285+wobble+(fi-7.0)*.0032*DETAIL;
  float strand=abs(radius-r);
  float width=.0017+H*.0015;
  float core=exp(-strand*strand/(width*width));
  float glow=exp(-strand*strand/(width*width*22.0));
  float twist=.55+.45*sin(a*3.0+T*.22+phase);
  float light=core*(.25+twist*.85)+glow*.24;
  vec3 silver=mix(vec3(.19,.22,.27),vec3(.92,.96,1.0),twist);
  col+=silver*light*(.55+GAIN*.45);
 }
 float inner=exp(-pow(max(0.0,.22-radius)*18.0,2.0));
 col+=vec3(.10,.12,.16)*inner*.10;
 gl_FragColor=vec4(clamp(col,0.0,1.0),1.0);
}`;
  const halo = `
precision highp float;
uniform vec2 R; uniform float T,B,M,H,GAIN,SPEED,DETAIL; uniform vec3 AUDIO;
vec3 spectrum(float x){return .5+.5*cos(6.28318*(x+vec3(0.0,.333,.667)));}
void main(){
 vec2 uv=gl_FragCoord.xy/R; vec2 p=(uv-.5)*vec2(R.x/R.y,1.0);
 float a=atan(p.y,p.x), r=length(p);
 float ring=.285+B*.035*sin(T*.8);
 float warp=sin(a*3.0+T*.23)*(.012+M*.025)+sin(a*7.0-T*.16)*(.006+H*.014);
 float d=abs(r-ring-warp);
 float soft=exp(-d*d/(.012*DETAIL+.0001));
 float broad=exp(-d*d/(.055*DETAIL+.0001));
 float inner=exp(-pow((r-ring+.035)*9.0,2.0));
 float hue=a/6.28318+T*.012+H*.035;
 vec3 rgb=spectrum(hue);
 float energy=(.30+GAIN*.45+B*.28+H*.10);
 vec3 col=rgb*(soft*.24+broad*.48+inner*.12)*energy;
 col+=rgb*broad*.18;
 gl_FragColor=vec4(clamp(col,0.0,1.0),1.0);
}`;

  const register = (def) => {
    const { _draw, ...publicDef } = def;
    publicDef.draw = _draw;
    window.kefeShaderVis.register(publicDef);
  };
  register(common('emerald-silk','Emerald Silk','≋','kefeEmeraldSilkCanvas',emerald,
    {gain:1.15,speed:.42,detail:1.0},
    [{id:'silk',label:'Silk Flow',values:{gain:1.15,speed:.42,detail:1.0}},{id:'surge',label:'Green Surge',values:{gain:1.55,speed:.72,detail:1.3}}],
    ));
  register(common('filament','Filament','◎','kefeFilamentCanvas',filament,
    {gain:1.2,speed:.32,detail:1.0},
    [{id:'silver',label:'Silver Thread',values:{gain:1.2,speed:.32,detail:1.0}},{id:'orbit',label:'Orbiting Mesh',values:{gain:1.65,speed:.58,detail:1.35}}],
    null,null));
  register(common('prismatic-halo','Prismatic Halo','◌','kefePrismaticHaloCanvas',halo,
    {gain:1.15,speed:.24,detail:1.0},
    [{id:'spectral',label:'Spectral',values:{gain:1.15,speed:.24,detail:1.0}},{id:'bloom',label:'Soft Bloom',values:{gain:1.7,speed:.38,detail:1.5}}],
    null,null));
})();