#!/usr/bin/env node
/* KEFE — visualiser integration audit. */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const read=p=>readFileSync(resolve(root,p),"utf8");
const page=read("editor.source.html");
const builtPage=read("editor.html");
const engine=read("app/visualiser/lattice-drive.js");
const editor=read("app/editor.js");
const tabs=read("beui-src/shadcn-visualiser-tabs.js");
const failures=[];
const check=(name,ok)=>{if(!ok)failures.push(name);};
const visualiserScripts=[...page.matchAll(/<script[^>]+src="\.\/app\/visualiser\/([^"]+\.js)[^"]*"><\/script>/g)].map(m=>m[1]).filter(n=>!["background.js","audio-overlay.js"].includes(n));
check("Source loads lattice and reference engines",JSON.stringify(visualiserScripts)===JSON.stringify(["lattice-drive.js","reference-motion.js"]));
const builtScripts=[...builtPage.matchAll(/<script[^>]+src="\.\/app\/visualiser\/([^"]+\.js)[^"]*"><\/script>/g)].map(m=>m[1]).filter(n=>!["background.js","audio-overlay.js"].includes(n));
check("Published page loads lattice and reference engines",JSON.stringify(builtScripts)===JSON.stringify(["lattice-drive.js","reference-motion.js"]));
check("engine is WebGL2",engine.includes("getContext('webgl2'"));
check("engine renders the 3D instanced lattice",engine.includes("gl.drawArrays(gl.POINTS,0,N*N*N)")&&engine.includes("gl_VertexID"));
check("engine reads KEFE shared audio graph",engine.includes("window.kefeAudioGraph")&&engine.includes("readFrequencyData"));
check("engine uses KEFE shared render loop for offline export",engine.includes("createRenderLoop")&&engine.includes("window.kefeFrameGate"));
check("engine exposes a compositable canvas and readiness",engine.includes("canvas:()=>canvas")&&engine.includes("isReady:"));
check("export compositor selects Lattice Drive",editor.includes("window.kefeLatticeDrive")&&editor.includes("lattice.canvas()"));
check("preview transforms include Lattice Drive canvas",editor.includes("kefeLatticeDriveCanvas"));
check("shadcn gallery presents Lattice Drive",tabs.includes("'lattice-drive'")&&tabs.includes("Lattice Drive"));
const reference=read("app/visualiser/reference-motion.js");
check("Reference scenes use lossless frames and shared audio",reference.includes("readFrequencyData")&&reference.includes("data.durations")&&reference.includes("ctx.drawImage"));
check("Reference export awaits deterministic frames",editor.includes("await activeLayer.prepareFrame(t)")&&reference.includes("offlineManaged: true"));
check("Reference scenes appear in gallery",tabs.includes("'prismatic-orb'")&&tabs.includes("'chrome-tiles'"));
if(failures.length){console.error("Lattice Drive audit failed:");failures.forEach(x=>console.error(" - "+x));process.exit(1);}
console.log("Lattice Drive audit passed: reference scenes, WebGL2 renderer, shared audio, preview and export wiring.");
