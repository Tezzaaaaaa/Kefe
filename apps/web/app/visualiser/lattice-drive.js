/* KEFE Lattice Drive — WebGL2 3D lattice visualiser.
   Uses KEFE's shared audio graph, render-loop scheduler and export compositor. */
(function () {
  'use strict';

  const PALETTES = [
    { name: 'Original', swatch: '#ff8a3a', colors: ['#f4f4f0','#ee1c1c','#ff7a00','#ffc400','#ff2fb0','#16e6e6','#3b5266','#ff8fcf'], fog: '#ff4d0a' },
    { name: 'Ember', swatch: '#e8501c', colors: ['#fff3dc','#ff3b12','#ff8a00','#ffc23a','#b81414','#ffd9a0','#8b3420','#f6a15d'], fog: '#e02a08' },
    { name: 'Glacier', swatch: '#3cc8ff', colors: ['#f2fbff','#2fd8ff','#6aa8ff','#9a7cff','#c8f4ff','#1f3fd8','#4566c9','#a8eaff'], fog: '#1a58ff' },
    { name: 'Neon', swatch: '#ff2fb0', colors: ['#ff2fb0','#18e8ff','#b8ff2e','#ffe24a','#f6f6ff','#8a4dff','#ff8a3a','#6ef5d2'], fog: '#9a1cff' },
    { name: 'Mono', swatch: '#d8d4d0', colors: ['#ffffff','#d2cfcb','#9c9894','#6a6662','#e8e5e1','#b9b5b1','#77736f','#f5f3f0'], fog: '#b8b4b0' }
  ];
  const AXES = [
    { name: 'Hex', label: '⟨111⟩', vector: [1,1,1] },
    { name: 'Square', label: '⟨100⟩', vector: [.035,.022,1] },
    { name: 'Rect', label: '⟨110⟩', vector: [1,1,.03] },
    { name: 'Skew', label: '⟨211⟩', vector: [2,1,1] },
    { name: 'Drift', label: '⟨321⟩', vector: [3,2,1] }
  ];
  const VS = [
    '#version 300 es',
    'precision highp float; precision highp int;',
    'uniform vec2 uRes; uniform float uTime,uN,uHalf,uSpeed,uStreak,uDot,uSens,uFlare,uHue,uPulse,uPulseAmp;',
    'uniform vec3 uCenter,uForward,uRight,uUp,uAudio,uFog,uPal[8];',
    'out vec3 vColor; out float vAlpha; out float vGlow;',
    'uint hash32(uint x){x^=x>>16u;x*=0x7feb352du;x^=x>>15u;x*=0x846ca68bu;x^=x>>16u;return x;}',
    'float rnd(uint x){return float(hash32(x)&65535u)/65535.0;}',
    'vec3 hueRotate(vec3 c,float a){float s=sin(a),k=cos(a);mat3 m=mat3(.299+.701*k+.168*s,.299-.299*k-.328*s,.299-.3*k+1.25*s,.587-.587*k+.33*s,.587+.413*k+.035*s,.587-.588*k-1.05*s,.114-.114*k-.497*s,.114-.114*k+.292*s,.114+.886*k-.203*s);return clamp(m*c,0.0,1.0);}',
    'void main(){',
    ' int n=int(uN+.5),id=gl_VertexID;int ix=id%n,iy=(id/n)%n,iz=id/(n*n);',
    ' uint seed=hash32(uint(ix)^hash32(uint(iy)^hash32(uint(iz))));float r=rnd(seed);',
    ' if(rnd(seed^7u)>.52){gl_Position=vec4(2.0,2.0,2.0,1.0);gl_PointSize=0.0;vColor=vec3(0.0);vAlpha=0.0;vGlow=0.0;return;}',
    ' vec3 jitter=vec3(rnd(seed^11u),rnd(seed^13u),rnd(seed^17u))-.5;',
    ' vec3 q=(vec3(float(ix),float(iy),float(iz))+jitter*.5)-uCenter;',
    ' float L=2.0*uHalf;q+=uHalf;q-=L*floor(q/L);q-=uHalf;',
    ' float z=dot(q,uForward);if(z<1.5){gl_Position=vec4(2.0,2.0,2.0,1.0);gl_PointSize=0.0;vColor=vec3(0.0);vAlpha=0.0;vGlow=0.0;return;}',
    ' float x=dot(q,uRight),y=dot(q,uUp),f=min(uRes.x,uRes.y)*.5/tan(.5);',
    ' vec2 p=vec2(x,y)*f/z;float radial=length(p)/max(1.0,min(uRes.x,uRes.y)*.5);',
    ' float streak=(.025+uSpeed*.012)*uStreak*(1.0+uAudio.x*.6);',
    ' vec2 tail=vec2(dot(q+uForward*streak,uRight),dot(q+uForward*streak,uUp))*f/max(1.5,z+streak);',
    ' float trail=length(tail-p);float pulse=exp(-pow((radial-uPulse)/.018,2.0))*uPulseAmp;',
    ' float detail=rnd(seed^31u);float size=clamp((2.0+uDot*3.0+uFlare*2.0*uAudio.z+pulse*5.0)*f/max(1.0,z),1.0,16.0);',
    ' float fog=smoothstep(.1*uHalf,.95*uHalf,length(q));',
    ' vec3 color=uPal[min(7,int(floor(r*8.0)))];color=mix(color,uFog,fog*.82);',
    ' color=hueRotate(color,uHue);color*=.88+.12*sin(uTime*(1.2+detail*3.0)+r*40.0);',
    ' color*=1.0+uAudio.x*uSens*.7+uAudio.y*uSens*.22;',
    ' color=mix(color,vec3(1.0),clamp(pulse*.8+uAudio.z*uFlare*.12,0.0,.65));',
    ' float alpha=(.24+.68*(1.0-fog))*(.55+detail*.45);',
    ' gl_Position=vec4(p/(uRes*.5),0.0,1.0);gl_PointSize=size*(1.0+min(trail,8.0)*uStreak*.04);',
    ' vColor=color;vAlpha=alpha;vGlow=clamp(uFlare*(.15+uAudio.z*.3)+pulse*.8,0.0,1.5);',
    '}'
  ].join('\n');
  const FS = [
    '#version 300 es',
    'precision highp float;',
    'in vec3 vColor;in float vAlpha;in float vGlow;out vec4 outColor;',
    'void main(){vec2 p=gl_PointCoord-.5;float d=length(p)*2.0;',
    ' float core=1.0-smoothstep(.12,.72,d);float halo=exp(-d*d*7.0)*vGlow;',
    ' float a=(core*.78+halo*.28)*vAlpha;if(a<.008)discard;',
    ' outColor=vec4(vColor*(core+halo),a);}'
  ].join('\n');

  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  const hex=h=>[parseInt(h.slice(1,3),16)/255,parseInt(h.slice(3,5),16)/255,parseInt(h.slice(5,7),16)/255];
  const norm=v=>{const l=Math.hypot(...v)||1;return v.map(x=>x/l);};
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
  const reduced=!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const cfg={sensitivity:1,speed:1,streak:1,twist:1,dot:1,flare:1,hue:0,cycle:30,cycleOn:false};
  try{const saved=JSON.parse(localStorage.getItem('kefe.latticeDrive.v1')||'null');if(saved)Object.assign(cfg,saved);}catch(_){}
  let stage,canvas,gl,program,loop,ui,enabled=false,active=false,error=null,last=0,tick=0,elapsed=0;
  let palette=0,axisMode=-1,axisIndex=0,axisFrom=norm(AXES[0].vector),axisTo=norm(AXES[0].vector),axisBlend=1,autoIndex=0;
  const autoSequence=[0,1,2,3,0,4,2,1],N=(navigator.hardwareConcurrency||8)<=4||innerWidth<700?36:44,HALF=N/2;
  let center=[.37,.62,.21],velocity=2,kick=0,roll=0,rollVelocity=0,ringRadius=.08,ringAlpha=0,energy=[0,0,0],previousEnergy=[0,0,0],peaks=[.15,.15,.15],spectrum=null;
  const uniforms={};
  const colors=new Float32Array(24);
  const fogColor=new Float32Array(3);
  function compile(type,source){const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){throw new Error(gl.getShaderInfoLog(shader)||'Shader compilation failed');}return shader;}
  function buildGL(){
    const vs=compile(gl.VERTEX_SHADER,VS),fs=compile(gl.FRAGMENT_SHADER,FS),p=gl.createProgram();
    gl.attachShader(p,vs);gl.attachShader(p,fs);gl.linkProgram(p);gl.deleteShader(vs);gl.deleteShader(fs);
    if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p)||'Shader link failed');
    program=p;gl.useProgram(program);
    ['uRes','uTime','uN','uHalf','uSpeed','uStreak','uDot','uSens','uFlare','uHue','uPulse','uPulseAmp','uCenter','uForward','uRight','uUp','uAudio','uFog','uPal'].forEach(k=>uniforms[k]=gl.getUniformLocation(program,k));
    gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE);gl.clearColor(0,0,0,0);
  }
  function resize(){
    if(!canvas||!stage)return false;const ex=window.kefeExportSize,r=ex?{width:ex.w,height:ex.h}:stage.getBoundingClientRect();if(r.width<2||r.height<2)return false;
    const d=ex?1:Math.min(window.devicePixelRatio||1,2),w=Math.max(2,Math.round(r.width*d)),h=Math.max(2,Math.round(r.height*d));
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    if(gl&&!gl.isContextLost())gl.viewport(0,0,canvas.width,canvas.height);return true;
  }
  function setPalette(index){
    palette=clamp(index,0,PALETTES.length-1);const p=PALETTES[palette];
    p.colors.forEach((c,i)=>colors.set(hex(c),i*3));fogColor.set(hex(p.fog));
    ui?.paletteButtons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===palette)));
    persist();
  }
  function persist(){try{localStorage.setItem('kefe.latticeDrive.v1',JSON.stringify(cfg));}catch(_){}}
  function readAudio(dt){
    const graph=window.kefeAudioGraph,analyser=graph?.analyser?.();
    const player=document.getElementById('kefeAudio');
    let raw=[0,0,0],hasAudio=!!(player&&!player.paused)||!!(graph?.status?.().state==='offline');
    if(analyser){
      if(!spectrum||spectrum.length!==analyser.frequencyBinCount)spectrum=new Uint8Array(analyser.frequencyBinCount);
      const result=graph.readFrequencyData?.(spectrum);
      if(result?.ok){
        const hz=(graph.context?.()?.sampleRate||48000)/(analyser.fftSize||2048);
        const band=(lo,hi)=>{const a=Math.max(1,Math.floor(lo/hz)),b=Math.min(spectrum.length-1,Math.ceil(hi/hz));let sum=0;for(let i=a;i<=b;i++)sum+=spectrum[i];return sum/(Math.max(1,b-a+1)*255);};
        raw=[band(30,150),band(150,2000),band(2000,9000)];hasAudio=true;
      }else hasAudio=false;
    }else hasAudio=false;
    raw.forEach((v,i)=>{peaks[i]=Math.max(v,peaks[i]*Math.exp(-dt*.35),.08);raw[i]=hasAudio?Math.pow(clamp(v/peaks[i],0,1),1.35):0;});
    const onset=raw[0]-previousEnergy[0];if(hasAudio&&onset>.045&&raw[0]>.3){kick=Math.max(kick,Math.min(1,.45+onset*3));ringRadius=.08;ringAlpha=Math.max(ringAlpha,Math.min(1,.35+onset*3));}
    previousEnergy=raw.slice();
    energy=energy.map((v,i)=>v+(raw[i]-v)*Math.min(1,(raw[i]>v ? .9 : .22)*dt*60));
    kick*=Math.exp(-dt/0.42);ringRadius+=dt*(.8+velocity*.12);ringAlpha*=Math.exp(-dt*1.8);
  }
  function setAxis(index){axisIndex=index;axisFrom=axisBlend<1?mix(axisFrom,axisTo,axisBlend):axisTo.slice();axisTo=norm(AXES[index].vector);axisBlend=0;ui?.axisButtons.forEach((b,i)=>b.setAttribute('aria-pressed',String(axisMode<0 ? i===0 : i===axisMode+1)));if(ui)ui.axisLabel.textContent='VIEW '+AXES[index].label;}
  function chooseAxis(mode){axisMode=mode;ui?.axisButtons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===mode+1)));if(mode>=0)setAxis(mode);}
  function updateCamera(dt,now){
    if(axisMode<0&&now-tick>18){autoIndex=(autoIndex+1)%autoSequence.length;setAxis(autoSequence[autoIndex]);tick=now;}
    axisBlend=Math.min(1,axisBlend+dt/3.4);const e=axisBlend*axisBlend*(3-2*axisBlend);
    const forward=norm(mix(axisFrom,axisTo,e)),reference=[.31,.83,-.46],right0=norm(cross(forward,reference)),up0=cross(right0,forward);
    const twist=cfg.twist*(.55+.9*(energy[0]+energy[1]+energy[2])/3)*(reduced ? .4 : 1);
    const wx=twist*(.07*Math.sin(now*.11+1)+.045*Math.sin(now*.27+2.1)),wy=twist*(.06*Math.sin(now*.14+4)+.04*Math.sin(now*.23+.7));
    const view=norm(forward.map((v,i)=>v+right0[i]*wx+up0[i]*wy)),right=norm(cross(view,reference)),up=cross(right,view);
    rollVelocity+=(.05+.2*energy[1])*cfg.twist*(Math.sin(now*.07)>0?1:-1)-rollVelocity*.08;roll+=rollVelocity*dt;
    const c=Math.cos(roll),s=Math.sin(roll),r2=right.map((v,i)=>v*c+up[i]*s),u2=right.map((v,i)=>-v*s+up[i]*c);
    const speed=(1.9+3.1*((energy[0]+energy[1]+energy[2])/3))*cfg.speed+kick*(cfg.speed*.5+.5);
    velocity+=(speed-velocity)*Math.min(1,dt*2);center=center.map((v,i)=>(v+view[i]*velocity*dt+2*HALF)%(2*HALF));
    return {forward:view,right:r2,up:u2};
  }
  function step(now){
    if(!shown()||document.hidden||!gl||gl.isContextLost())return false;
    if(window.kefeFrameGate&&!window.kefeFrameGate(now))return true;
    if(!resize())return true;
    const dt=Math.min(.05,Math.max(0,(now-(last||now))/1000));last=now;elapsed+=dt;
    if(cfg.cycleOn){cfg.hue=(cfg.hue+dt*cfg.cycle*(reduced ? .3 : 1))%360;const hue=ui?.fields.hue;if(hue)hue.value=cfg.hue;const out=ui?.outputs.hue;if(out)out.textContent=Math.round(cfg.hue)+'°';}
    readAudio(dt);
    const cam=updateCamera(dt,elapsed);
    gl.useProgram(program);gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(uniforms.uRes,canvas.width,canvas.height);gl.uniform1f(uniforms.uTime,elapsed);
    gl.uniform1f(uniforms.uN,N);gl.uniform1f(uniforms.uHalf,HALF);
    gl.uniform1f(uniforms.uSpeed,velocity);gl.uniform1f(uniforms.uStreak,cfg.streak);gl.uniform1f(uniforms.uDot,cfg.dot);
    gl.uniform1f(uniforms.uSens,cfg.sensitivity);gl.uniform1f(uniforms.uFlare,cfg.flare);gl.uniform1f(uniforms.uHue,cfg.hue*Math.PI/180);
    gl.uniform1f(uniforms.uPulse,ringRadius);gl.uniform1f(uniforms.uPulseAmp,ringAlpha);
    gl.uniform3fv(uniforms.uCenter,center);gl.uniform3fv(uniforms.uForward,cam.forward);gl.uniform3fv(uniforms.uRight,cam.right);gl.uniform3fv(uniforms.uUp,cam.up);
    gl.uniform3f(uniforms.uAudio,...energy);gl.uniform3fv(uniforms.uFog,fogColor);gl.uniform3fv(uniforms.uPal,colors);
    gl.drawArrays(gl.POINTS,0,N*N*N);
    ui?.meterBars.forEach((bar,i)=>{bar.style.width=Math.round(energy[i]*100)+'%';});
    return true;
  }
  function field(label,key,min,max,step,format){
    const wrap=document.createElement('label');wrap.className='kefe-visualiser-field';
    const head=document.createElement('span'),name=document.createElement('b'),out=document.createElement('output'),input=document.createElement('input');
    name.textContent=label;input.type='range';input.min=min;input.max=max;input.step=step;input.value=cfg[key];input.setAttribute('aria-label',label);
    out.textContent=format(Number(cfg[key]));head.append(name,out);wrap.append(head,input);
    input.addEventListener('input',()=>{cfg[key]=Number(input.value);out.textContent=format(cfg[key]);persist();});
    return {wrap,input,out};
  }
  function group(title,children){
    const g=document.createElement('div');g.className='kefe-visualiser-control-group';
    const h=document.createElement('div');h.className='kefe-label';h.textContent=title;g.appendChild(h);
    children.forEach(x=>g.appendChild(x));return g;
  }
  function chip(text,action){
    const b=document.createElement('button');b.type='button';b.className='kefe-btn';b.textContent=text;b.addEventListener('click',action);return b;
  }
  function init(){
    const nav=document.querySelector('.kefe-vis-tabs'),form=document.querySelector('.kefe-visualiser-form');stage=document.querySelector('.kefe-stage');
    if(!nav||!form||!stage){console.error('[KEFE Lattice Drive] Editor mount points missing.');return;}
    canvas=document.createElement('canvas');canvas.id='kefeLatticeDriveCanvas';canvas.setAttribute('aria-label','Audio reactive 3D lattice visualiser');
    Object.assign(canvas.style,{position:'absolute',inset:'0',width:'100%',height:'100%',display:'none',opacity:'1',zIndex:'2',pointerEvents:'none'});
    stage.insertBefore(canvas,document.getElementById('kefeCanvas')||null);
    try{gl=canvas.getContext('webgl2',{antialias:false,alpha:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});if(!gl)throw new Error('WebGL2 is unavailable.');buildGL();}
    catch(e){error=e;console.error('[KEFE Lattice Drive]',e);}
    const view=document.createElement('section');view.className='kefe-vis-view kefe-lattice-drive-view';view.id='kefeVisLatticeDriveView';view.hidden=true;
    const intro=document.createElement('p');intro.className='kefe-meta';intro.textContent='Fly through a 3D crystal lattice that responds to the track.';view.appendChild(intro);
    const fields={};const outputs={};
    const paletteButtons=PALETTES.map((p,i)=>{const b=chip(p.name,()=>setPalette(i));b.setAttribute('aria-pressed',String(i===palette));return b;});
    const axisButtons=[chip('Auto',()=>chooseAxis(-1)),...AXES.map((a,i)=>chip(a.name,()=>chooseAxis(i)))];
    const axisLabel=document.createElement('p');axisLabel.className='kefe-meta';axisLabel.textContent='VIEW '+AXES[0].label;
    view.append(group('Colour',paletteButtons),group('View axis',axisButtons),axisLabel);
    const flight=[
      ['sensitivity','Sensitivity',0,2,.01,v=>Math.round(v*100)+'%'],
      ['speed','Speed',0,2,.01,v=>v.toFixed(2)+'×'],
      ['streak','Streak',0,2,.01,v=>Math.round(v*100)+'%'],
      ['twist','Twist',0,2,.01,v=>Math.round(v*100)+'%']
    ].map(([key,label,min,max,step,fmt])=>{const f=field(label,key,min,max,step,fmt);fields[key]=f.input;outputs[key]=f.out;return f.wrap;});
    const look=[
      ['dot','Dot size',.5,1.8,.01,v=>v.toFixed(2)+'×'],
      ['flare','Flare',0,2,.01,v=>Math.round(v*100)+'%'],
      ['hue','Hue shift',0,360,1,v=>Math.round(v)+'°']
    ].map(([key,label,min,max,step,fmt])=>{const f=field(label,key,min,max,step,fmt);fields[key]=f.input;outputs[key]=f.out;return f.wrap;});
    const cycle=chip(cfg.cycleOn?'Cycle hues on':'Cycle hues off',()=>{cfg.cycleOn=!cfg.cycleOn;cycle.textContent='Cycle hues '+(cfg.cycleOn?'on':'off');cycleField.wrap.hidden=!cfg.cycleOn;persist();});
    const cycleField=field('Cycle speed','cycle',2,120,1,v=>Math.round(v)+'°/s');cycleField.wrap.hidden=!cfg.cycleOn;fields.cycle=cycleField.input;outputs.cycle=cycleField.out;
    const meters=document.createElement('div');meters.className='kefe-lattice-meters';meters.style.cssText='display:grid;gap:8px';
    const meterBars=['Bass','Mids','Highs'].map(label=>{const row=document.createElement('div');row.className='kefe-lattice-meter';row.style.cssText='display:grid;grid-template-columns:54px minmax(0,1fr);gap:10px;align-items:center;font-size:11px;color:var(--muted)';const name=document.createElement('span');name.textContent=label;const track=document.createElement('i');track.style.cssText='display:block;height:6px;border-radius:3px;background:var(--line);overflow:hidden';const bar=document.createElement('b');bar.style.cssText='display:block;height:100%;width:0;background:var(--accent);border-radius:3px;transition:width .08s linear';track.appendChild(bar);row.append(name,track);meters.appendChild(row);return bar;});
    view.append(group('Flight',flight),group('Look',[...look,cycle,cycleField.wrap]),group('Signal',[meters]));
    form.appendChild(view);
    const power=document.createElement('button');power.type='button';power.className='kefe-btn kefe-switch kefe-vis-option-power';power.setAttribute('role','switch');power.setAttribute('aria-checked','false');power.setAttribute('aria-label','Lattice Drive visualiser');
    const state=document.createElement('span');state.className='kefe-switch-state';state.textContent='Off';
    const track=document.createElement('span');track.className='kefe-switch-track';track.setAttribute('aria-hidden','true');const thumb=document.createElement('span');thumb.className='kefe-switch-thumb';track.appendChild(thumb);power.append(state,track);
    power.addEventListener('click',e=>{e.stopPropagation();setEnabled(!enabled);});
    const tab=document.createElement('button');tab.type='button';tab.className='kefe-btn';tab.setAttribute('role','tab');tab.dataset.visualiser='lattice-drive';tab.dataset.icon='✳';tab.setAttribute('aria-controls',view.id);tab.setAttribute('aria-label','Lattice Drive visualiser');tab.title='Lattice Drive visualiser';tab.textContent='Lattice Drive';tab.setAttribute('aria-selected','false');
    const option=document.createElement('div');option.className='kefe-vis-option';option.append(tab,power);nav.appendChild(option);
    tab.addEventListener('click',()=>{
      form.querySelectorAll('.kefe-vis-view').forEach(v=>v.hidden=v!==view);
      nav.querySelectorAll('.kefe-vis-option [role="tab"]').forEach(b=>{const selected=b===tab;b.classList.toggle('primary',selected);b.setAttribute('aria-selected',String(selected));});
      const heading=document.getElementById('kefeVisualiserHeading'),description=document.getElementById('kefeVisualiserDescription');
      if(heading)heading.textContent='Lattice Drive';if(description)description.textContent='';
      const row=document.querySelector('.kefe-visualiser-preset-row');if(row)row.hidden=true;
      setActive(true);window.dispatchEvent(new CustomEvent('kefe-visualiser-select',{detail:{id:'lattice-drive'}}));
    });
    function onSelect(e){if(e.detail?.id==='lattice-drive')return;view.hidden=true;setActive(false);}
    window.addEventListener('kefe-visualiser-select',onSelect);
    window.addEventListener('resize',resize);window.addEventListener('kefe-stage-resize',resize);
    canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();loop?.stop();gl=null;});
    canvas.addEventListener('webglcontextrestored',()=>{error=null;try{gl=canvas.getContext('webgl2',{antialias:false,alpha:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});buildGL();resize();if(shown())start();}catch(err){error=err;syncUI();}});
    ui={power,state,paletteButtons,axisButtons,axisLabel,fields,outputs,meterBars};
    setPalette(palette);chooseAxis(-1);
    loop=window.kefeResilience?.createRenderLoop?.(step,{onError:err=>{error=err;setEnabled(false);console.error('[KEFE Lattice Drive render]',err);}})||null;
    resize();syncUI();
    window.kefeLatticeDrive={
      setEnabled,setActive,isReady:()=>!!(gl&&!gl.isContextLost()&&program&&canvas?.width>1&&canvas?.height>1),
      getState:()=>({enabled:shown()&&!!(gl&&!gl.isContextLost()),power:enabled&&!error,active,ready:!!(gl&&!gl.isContextLost()&&program),settings:{...cfg},palette:PALETTES[palette].name,axis:AXES[axisIndex].label}),
      canvas:()=>canvas
    };
  }
  function shown(){return enabled&&active&&!error;}
  function syncUI(){
    if(canvas)canvas.style.display=shown()?'block':'none';
    if(ui){ui.power.disabled=!!error;ui.state.textContent=error?'Unavailable':(enabled?'On':'Off');ui.power.classList.toggle('is-on',enabled&&!error);ui.power.setAttribute('aria-checked',String(enabled&&!error));}
  }
  function start(){if(!shown()||document.hidden)return;if(!gl||gl.isContextLost()){try{gl=canvas.getContext('webgl2',{antialias:false,alpha:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});buildGL();}catch(e){error=e;syncUI();return;}}resize();last=0;loop?.start();}
  function setEnabled(value){enabled=!!value;if(enabled&&!error)start();else loop?.stop();syncUI();}
  function setActive(value){active=!!value;if(shown())start();else loop?.stop();syncUI();}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();