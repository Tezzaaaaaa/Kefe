#!/usr/bin/env node
/* KEFE — visualiser integration audit. */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const read=p=>readFileSync(resolve(root,p),"utf8");
const page=read("editor.source.html");
const builtPage=read("editor.html");
const editor=read("app/editor.js");
const tabs=read("beui-src/shadcn-visualiser-tabs.js");
const failures=[];
const check=(name,ok)=>{if(!ok)failures.push(name);};
const scripts=text=>[...text.matchAll(/<script[^>]+src="\.\/app\/visualiser\/([^"]+\.js)[^"]*"><\/script>/g)].map(m=>m[1].split('?')[0]).filter(n=>!["background.js","audio-overlay.js"].includes(n));
const expected=["lattice-drive.js","reference-motion.js","chroma.js"];
check("Source loads lattice, reference and CHROMA engines",JSON.stringify(scripts(page))===JSON.stringify(expected));
check("Published page loads lattice, reference and CHROMA engines",JSON.stringify(scripts(builtPage))===JSON.stringify(expected));

const lattice=read("app/visualiser/lattice-drive.js");
check("Lattice Drive is WebGL2",lattice.includes("getContext('webgl2'"));
check("Lattice Drive renders the 3D instanced lattice",lattice.includes("gl.drawArrays(gl.POINTS,0,N*N*N)")&&lattice.includes("gl_VertexID"));
check("Lattice Drive uses shared audio and render loops",lattice.includes("window.kefeAudioGraph")&&lattice.includes("readFrequencyData")&&lattice.includes("createRenderLoop")&&lattice.includes("window.kefeFrameGate"));
check("Lattice Drive exposes a compositable canvas and readiness",lattice.includes("canvas:()=>canvas")&&lattice.includes("isReady:"));
check("export compositor selects Lattice Drive",editor.includes("window.kefeLatticeDrive")&&editor.includes("lattice.canvas()"));
check("preview transforms include Lattice Drive",editor.includes("kefeLatticeDriveCanvas"));
check("gallery presents Lattice Drive",tabs.includes("'lattice-drive'")&&tabs.includes("Lattice Drive"));

const reference=read("app/visualiser/reference-motion.js");
check("Reference scenes use lossless frames and shared audio",reference.includes("readFrequencyData")&&reference.includes("data.durations")&&reference.includes("ctx.drawImage"));
check("Reference export awaits deterministic frames",editor.includes("await activeLayer.prepareFrame(t)")&&reference.includes("offlineManaged: true"));
check("Reference scenes appear in gallery",['prismatic-orb','chrome-tiles','kaleido-tunnel','caustic-waves','cobalt-bloom'].every(id=>tabs.includes(`'${id}'`)&&reference.includes(`'${id}'`)));
check("Reference scenes participate in preview transforms",editor.includes("document.querySelectorAll('[data-reference-visualiser]')"));

const chroma=read("app/visualiser/chroma.js");
const renderer=read("app/chroma/renderer.js");
check("Chromatic Orb preserves the GIF reference",renderer.includes('chromatic-orb.gif')&&renderer.includes('gifuct')&&chroma.includes('frames: renderer.frames.length'));
check("Chromatic Orb reads shared audio through readFrequencyData",chroma.includes('readFrequencyData')&&chroma.includes('audioSample')&&chroma.includes('band(35, 180)'));
check("Chromatic Orb uses shared frame gate and offline render loop",chroma.includes('window.kefeFrameGate')&&chroma.includes('createRenderLoop'));
check("Chromatic Orb has mutually-exclusive lifecycle and power",chroma.includes("'kefe-visualiser-select'")&&chroma.includes('setActive(true)')&&chroma.includes('setEnabled(!enabled)')&&chroma.includes("Continue with Lattice Drive")&&chroma.includes('lattice-drive'));
check("Chromatic Orb exposes preview and export canvas contracts",chroma.includes('canvas: () => renderer.activeCanvas')&&chroma.includes('canvases: () => [renderer.canvas, renderer.activeCanvas]')&&chroma.includes('kefeChromaFallbackCanvas'));
check("export compositor selects Chromatic Orb",editor.includes('window.kefeChroma?.getState?.().enabled')&&editor.includes('window.kefeChroma.canvas?.()')&&editor.includes("blend:'source-over'"));
check("preview transforms include both Chromatic Orb canvases",editor.includes('window.kefeChroma?.canvases?.()'));
check("gallery presents Chromatic Orb with original artwork",tabs.includes('chroma:')&&tabs.includes('Chromatic Orb')&&tabs.includes('art: "chroma"')&&read('beui-src/shadcn-kefe.css').includes('chromatic-orb-preview.png'));
for(const file of ['app/vendor/gifuct/gifuct.min.js','app/chroma/renderer.js','app/visualiser/chroma.js'])check(`source and published pages load ${file}`,page.includes(file)&&builtPage.includes(file));

if(failures.length){console.error("Visualiser wiring audit failed:");failures.forEach(x=>console.error(" - "+x));process.exit(1);}
console.log("Visualiser wiring audit passed: Chromatic Orb, Lattice Drive, Prismatic Orb, Chrome Tiles, Kaleido Tunnel, Caustic Waves and Cobalt Bloom are fully connected.");
