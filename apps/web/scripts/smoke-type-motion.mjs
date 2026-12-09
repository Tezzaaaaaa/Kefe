import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const win = { addEventListener(){}, kefeEffectUtils:{ activeLine:(lines,t)=>{let i=-1;lines.forEach((l,k)=>{if(t>=l.time)i=k});return i<0?null:{index:i,line:{...lines[i],endTime:lines[i+1]?.time??lines[i].time+3}}} } };
const ctx = { window: win, document:{readyState:'complete',addEventListener(){},getElementById(){return null},querySelector(){return null},createElement(){return {getContext(){return null},style:{}}}}, localStorage:{getItem(){return null},setItem(){}}, console, setInterval(){return 1}, clearInterval(){}, Math, JSON, Object, Array, Number, isFinite };
win.window = win; vm.createContext(Object.assign(win, ctx));
vm.runInContext(readFileSync(new URL('../app/ui/type-motion.js', import.meta.url),'utf8'), win);
const T = win.kefeTypeMotion;
// Slide-up preset-like animation
const m = { on:true, trigger:'line', speed:1, loop:'off', origin:[.5,.5], start:{x:0,y:40,rotate:0,opacity:0,scale:100}, steps:[{dur:1,delay:0,ease:'linear',curve:[.25,.1,.25,1],path:0,x:0,y:0,rotate:0,opacity:100,scale:100}] };
let v = T.evaluate(m,0); assert.equal(v.y,40); assert.equal(v.opacity,0);
v = T.evaluate(m,.5); assert.ok(Math.abs(v.y-20)<1e-9 && Math.abs(v.opacity-50)<1e-9);
v = T.evaluate(m,5); assert.equal(v.y,0); assert.equal(v.opacity,100);
// cycle loop wraps, reverse ping-pongs
const c = {...m, loop:'cycle'}; assert.ok(Math.abs(T.evaluate(c,1.5).y-20)<1e-9);
const r = {...m, loop:'reverse'}; assert.ok(Math.abs(T.evaluate(r,1.5).y-20)<1e-9); assert.ok(Math.abs(T.evaluate(r,1.25).y-10)<1e-9);
// two steps with delay
const two = {...m, start:{x:0,y:0,rotate:0,opacity:100,scale:100}, steps:[{...m.steps[0],dur:1,y:0,scale:200},{...m.steps[0],dur:1,delay:.5,y:0,scale:100}]};
assert.equal(T.evaluate(two,1).scale,200); assert.equal(T.evaluate(two,1.4).scale,200); assert.ok(Math.abs(T.evaluate(two,2).scale-150)<1e-9); assert.equal(T.evaluate(two,2.5).scale,100);
// easing endpoints
['linear','in','out','inout','inback','outback','inoutback'].forEach(k=>{});
const cb = T.cubicBezier(.25,.1,.25,1); assert.equal(cb(0),0); assert.equal(cb(1),1); assert.ok(cb(.5)>.5 && cb(.5)<1);
// path curve bends away from straight line
const bent = {...m, start:{x:0,y:0,rotate:0,opacity:100,scale:100}, steps:[{...m.steps[0],x:100,y:0,path:100,opacity:100}]};
assert.ok(Math.abs(T.evaluate(bent,.5).y)>10, 'curved path leaves the straight line');
// state normalisation clamps
T.apply({motion:{on:true,steps:Array.from({length:40},()=>({dur:-5}))}},'x'); assert.equal(T.state('x').motion.steps.length,20); assert.ok(T.state('x').motion.steps[0].dur>=.05);
console.log('PASS: type-motion maths (steps, delay, loop cycle/reverse, easing, bezier path, clamping)');
const src = readFileSync(new URL('../editor.source.html', import.meta.url), 'utf8');
assert.match(src, /app\/ui\/type-motion\.js/, 'Editor source loads the type and motion layer');
assert.match(src, /app\/ui\/type-motion\.css/, 'Editor source loads the type and motion styles');
const layer = readFileSync(new URL('../app/ui/style-layer.js', import.meta.url), 'utf8');
assert.match(layer, /kefeTypeMotion/, 'Style layer calls the type and motion hooks');
console.log('PASS: type-motion wiring in editor source and style layer');
/* Export sharpness: every visualiser that sizes its own canvas must honour the export size during an offline render. */
const ed = readFileSync(new URL('../app/editor.js', import.meta.url), 'utf8');
assert.match(ed, /window\.kefeExportSize=\{w:dims\[0\],h:dims\[1\]\}/, 'export publishes its output size to the visualisers');
assert.match(ed, /window\.kefeExportSize=null/, 'export size is cleared when the render ends');
for (const f of ['visualiser/fluted-glass.js','visualiser/liquid-glass.js','visualiser/lattice-drive.js','visualiser/reference-motion.js','visualiser/shader-vis.js','visualiser/slow-light.js','chroma/renderer.js']) {
  assert.match(readFileSync(new URL('../app/' + f, import.meta.url), 'utf8'), /kefeExportSize/, f + ' draws at the export size during export');
}
console.log('PASS: visualisers render at export resolution');
