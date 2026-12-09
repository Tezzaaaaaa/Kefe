#!/usr/bin/env node
/* KEFE — visualiser integration audit. */
import { existsSync, readFileSync } from "node:fs";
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
const expected=["lattice-drive.js","reference-motion.js","chroma.js","haze-glow.js","base-motion.js"];
check("Source loads lattice, reference, CHROMA and Haze Glow engines",JSON.stringify(scripts(page))===JSON.stringify(expected));
check("Published page loads lattice, reference, CHROMA and Haze Glow engines",JSON.stringify(scripts(builtPage))===JSON.stringify(expected));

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
const core=read("app/chroma/core.js");
check("Chromatic Orb preserves the supplied GIF reference",renderer.includes('gifuct')&&renderer.includes('CORE.scene(')&&core.includes('spectrum-bloom.gif')&&core.includes('chromatic-orb.gif')&&chroma.includes('frames: renderer.frames.length')&&renderer.includes('CORE.referenceTime'));
check("Both reference scenes stay registered in the shared core",core.includes('spectrum-bloom.gif')&&core.includes('chromatic-orb.gif')&&core.includes('SCENES')&&core.includes('DEFAULT_SCENE'));
check("Scene switching reuses one canvas through switchScene",renderer.includes('switchScene(')&&renderer.includes('loadScene('));
check("Frame timing is authored in milliseconds, not seconds",renderer.includes('elapsed += this.frameSeconds(frame) * 1000'));
check("Chromatic Orb reads shared audio through readFrequencyData",chroma.includes('readFrequencyData')&&chroma.includes('audioSample')&&chroma.includes('band(35, 180)'));
check("Chromatic Orb uses shared frame gate and offline render loop",chroma.includes('window.kefeFrameGate')&&chroma.includes('createRenderLoop'));
check("Chromatic Orb has mutually-exclusive lifecycle and power",chroma.includes("'kefe-visualiser-select'")&&chroma.includes('setActive(true)')&&chroma.includes('setEnabled(!enabled)')&&chroma.includes("Continue with Lattice Drive")&&chroma.includes('lattice-drive'));
check("Chromatic Orb exposes preview and export canvas contracts",chroma.includes('canvas: () => renderer.activeCanvas')&&chroma.includes('canvases: () => [renderer.canvas, renderer.activeCanvas]')&&chroma.includes('kefeChromaFallbackCanvas'));
check("export compositor selects Chromatic Orb",editor.includes('window.kefeChroma?.getState?.().enabled')&&editor.includes('window.kefeChroma.canvas?.()')&&editor.includes("blend:'source-over'"));
check("preview transforms include both Chromatic Orb canvases",editor.includes('window.kefeChroma?.canvases?.()'));
check("gallery presents Chromatic Orb with original artwork",tabs.includes('chroma:')&&tabs.includes('Chromatic Orb')&&tabs.includes('art: "chroma"')&&read('beui-src/shadcn-kefe.css').includes('chromatic-orb-preview.png'));
for(const file of ['app/vendor/gifuct/gifuct.min.js','app/chroma/core.js','app/chroma/renderer.js','app/visualiser/chroma.js'])check(`source and published pages load ${file}`,page.includes(file)&&builtPage.includes(file));
const haze=read("app/visualiser/haze-glow.js"),hazeCore=read("app/vendor/hazeglow/core.mjs");
check("Haze Glow renders the supplied Hazeglow generator configuration",haze.includes("shape: 'pill'")&&haze.includes("'#6a3df5', '#35aef2', '#c9a0e8', '#f59a22', '#3a5cf5', '#5a28e8'")&&haze.includes("motion: 'drift'")&&haze.includes("grain: 0.3"));
check("Haze Glow vendors the hazeglow core with no remote references",hazeCore.includes("createRenderer")&&hazeCore.includes("webgl2")&&!/https?:\/\//.test(hazeCore));
check("Haze Glow uses shared audio and render loops",haze.includes("window.kefeAudioGraph")&&haze.includes("readFrequencyData")&&haze.includes("createRenderLoop")&&haze.includes("window.kefeFrameGate"));
check("Haze Glow exposes a compositable canvas and readiness",haze.includes("canvas: () => canvas")&&haze.includes("isReady:")&&haze.includes("'kefe-visualiser-select'")&&haze.includes("setEnabled"));
check("export compositor selects Haze Glow",editor.includes("window.kefeHazeGlow")&&editor.includes("haze.canvas()"));
check("preview transforms include Haze Glow",editor.includes("kefeHazeGlowCanvas"));
check("gallery presents Haze Glow",tabs.includes("haze-glow")&&tabs.includes("Haze Glow")&&tabs.includes("art: \"haze-glow\"")&&read("beui-src/shadcn-kefe.css").includes("data-art=\"haze-glow\""));
const baseMotion=read("app/visualiser/base-motion.js");
check("Base motion scenes render the supplied base images",["fluted-glow.jpg","grain-bands.jpg","sphere-grid.jpg","serpentine.jpg"].every(file=>baseMotion.includes(file))&&["fluted-glow","grain-bands","sphere-grid","serpentine"].every(id=>baseMotion.includes(`'${id}'`)));
check("Base motion uses shared audio and render loops",baseMotion.includes("window.kefeAudioGraph")&&baseMotion.includes("readFrequencyData")&&baseMotion.includes("createRenderLoop")&&baseMotion.includes("window.kefeFrameGate"));
check("Base motion exposes a compositable canvas and readiness",baseMotion.includes("canvas: () => canvas")&&baseMotion.includes("isReady:")&&baseMotion.includes("'kefe-visualiser-select'")&&baseMotion.includes("setEnabled"));
check("export compositor selects Base motion",editor.includes("window.kefeBaseMotion")&&editor.includes("baseMotion.canvas()"));
check("preview transforms include Base motion canvases",editor.includes("document.querySelectorAll('[data-base-visualiser]')"));
check("gallery presents Base motion scenes",["fluted-glow","grain-bands","sphere-grid","serpentine"].every(id=>tabs.includes(`"${id}"`))&&["Fluted Glow","Grain Bands","Sphere Grid","Serpentine"].every(name=>tabs.includes(name))&&read("beui-src/shadcn-kefe.css").includes('data-art="serpentine"'));
check("supplied base images ship beside the engine",["fluted-glow.jpg","grain-bands.jpg","sphere-grid.jpg","serpentine.jpg"].every(file=>existsSync(resolve(root,"app/visualiser/bases/"+file))));
const bloomPage=read("index.html"), bloomCore=read("app/chroma/core.js"), bloomBridge=read("app/chroma/app.js"), bloomStudio=read("beui-src/spectrum-bloom-studio.js"), standaloneBuilder=read("scripts/build-chroma-standalone.mjs");
check("Spectrum Bloom home loads its core and bridge, with the studio bundled by the build",["app/chroma/core.js","app/chroma/renderer.js","app/chroma/audio.js","app/chroma/app.js"].every(file=>bloomPage.includes(file))&&standaloneBuilder.includes("beui-src/spectrum-bloom-studio.js")&&bloomPage.includes("type=\"module\""));
check("Spectrum Bloom shader core stays WebGL and pure",bloomCore.includes("gl_FragColor")&&bloomCore.includes("uPlateOrigin")&&!bloomCore.includes("document."));
check("Spectrum Bloom bridge waits for the React stage",bloomBridge.includes('MutationObserver')&&bloomBridge.includes('spectrum-bloom-mounted')&&bloomBridge.includes('window.spectrumBloom'));
check("Spectrum Bloom studio is built from shadcn primitives",['components/ui/button.js','components/ui/slider.js','components/ui/tabs.js','components/ui/card.js','components/ui/dialog.js'].every(file=>bloomStudio.includes(file)));
check("Spectrum Bloom reference delay is the supplied 3 cs",bloomCore.includes("FRAME_DELAY = 0.03"));

if(failures.length){console.error("Visualiser wiring audit failed:");failures.forEach(x=>console.error(" - "+x));process.exit(1);}
console.log("Visualiser wiring audit passed: Chromatic Orb, Lattice Drive, Haze Glow, Base motion (Fluted Glow, Grain Bands, Sphere Grid, Serpentine), Prismatic Orb, Chrome Tiles, Kaleido Tunnel, Caustic Waves and Cobalt Bloom are fully connected.");
