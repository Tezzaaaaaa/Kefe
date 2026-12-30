/**
 * TextGrad — procedural, text-aware gradients for live lyric typography.
 * Every glyph receives its own gradient field, so colour stays attached to
 * the character as the source line, font or tracking changes.
 */
import type { LyricFrame, LyricRenderer } from '@/engine/contracts';
import { readBoolean, readNumber, readString } from '@/engine/contracts';
import { fontSpec, measureTracked } from '@/engine/text';
import { nearestWeight } from '@/features/typography/fonts';
import { alignmentX, prepareLine } from '../shared';

type RGB = [number, number, number];
type Lab = [number, number, number];

const PALETTES = [
  { value: 'aurora', label: 'Aurora', colours: ['#55f5d0', '#4c8dff', '#c26cff', '#ff77b7'] },
  { value: 'spectrum', label: 'Spectrum', colours: ['#ff4d6d', '#ffb703', '#70e000', '#3a86ff'] },
  { value: 'sunset', label: 'Solar flare', colours: ['#ffdc80', '#ff8157', '#ed4b9b', '#713bce'] },
  { value: 'ocean', label: 'Deep ocean', colours: ['#b9f3ff', '#42c7df', '#2468c7', '#34245f'] },
  { value: 'chrome', label: 'Liquid chrome', colours: ['#ffffff', '#8c9aaa', '#f8fbff', '#526274'] },
  { value: 'candy', label: 'Candy', colours: ['#ff9de2', '#a78bfa', '#67e8f9', '#fff0a8'] },
] as const;

const clamp = (value: number, min = 0, max = 1) => Math.max(min, Math.min(max, value));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

function rgb(hex: string): RGB {
  const clean = /^#[\da-f]{6}$/i.test(hex) ? hex.slice(1) : 'ffffff';
  return [0, 2, 4].map((i) => Number.parseInt(clean.slice(i, i + 2), 16)) as RGB;
}
function hex(value: RGB): string {
  return '#' + value.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
}
function toLinear(v: number): number {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}
function fromLinear(v: number): number {
  const c = v <= 0.0031308 ? v * 12.92 : 1.055 * Math.max(0, v) ** (1 / 2.4) - 0.055;
  return c * 255;
}
function rgbToOklab(c: RGB): Lab {
  const r = toLinear(c[0]), g = toLinear(c[1]), b = toLinear(c[2]);
  const l = Math.cbrt(0.4122214708*r + 0.5363325363*g + 0.0514459929*b);
  const m = Math.cbrt(0.2119034982*r + 0.6806995451*g + 0.1073969566*b);
  const s = Math.cbrt(0.0883024619*r + 0.2817188376*g + 0.6299787005*b);
  return [0.2104542553*l + 0.793617785*m - 0.0040720468*s, 1.9779984951*l - 2.428592205*m + 0.4505937099*s, 0.0259040371*l + 0.7827717662*m - 0.808675766*s];
}
function oklabToRgb(c: Lab): RGB {
  const l = (c[0] + 0.3963377774*c[1] + 0.2158037573*c[2]) ** 3;
  const m = (c[0] - 0.1055613458*c[1] - 0.0638541728*c[2]) ** 3;
  const s = (c[0] - 0.0894841775*c[1] - 1.291485548*c[2]) ** 3;
  return [
    fromLinear(4.0767416621*l - 3.3077115913*m + 0.2309699292*s),
    fromLinear(-1.2684380046*l + 2.6097574011*m - 0.3413193965*s),
    fromLinear(-0.0041960863*l - 0.7034186147*m + 1.707614701*s),
  ];
}
function rgbToHsl(c: RGB): [number, number, number] {
  const [r,g,b] = c.map(v => v / 255) as RGB;
  const max = Math.max(r,g,b), min = Math.min(r,g,b), d = max-min;
  let h = 0;
  const l = (max+min)/2;
  const s = d === 0 ? 0 : d/(1-Math.abs(2*l-1));
  if (d) {
    if (max === r) h = ((g-b)/d)%6;
    else if (max === g) h = (b-r)/d+2;
    else h = (r-g)/d+4;
    h /= 6;
  }
  return [h < 0 ? h+1 : h, s, l];
}
function hslToRgb([h,s,l]: [number,number,number]): RGB {
  const k = (n:number) => (n+h*12)%12;
  const a = s*Math.min(l,1-l);
  return [0,8,4].map(n => 255*(l-a*Math.max(-1,Math.min(k(n)-3,9-k(n),1)))) as RGB;
}
function interpolate(a: RGB, b: RGB, t: number, space: string): RGB {
  if (space === 'oklab') {
    const x=rgbToOklab(a), y=rgbToOklab(b);
    return oklabToRgb(x.map((v,i)=>mix(v,y[i]!,t)) as Lab);
  }
  if (space === 'hsl') {
    const x=rgbToHsl(a), y=rgbToHsl(b);
    let dh=y[0]-x[0];
    if (dh>0.5) dh-=1;
    if (dh< -0.5) dh+=1;
    return hslToRgb([((x[0]+dh*t)%1+1)%1,mix(x[1],y[1],t),mix(x[2],y[2],t)]);
  }
  return a.map((v,i)=>mix(v,b[i]!,t)) as RGB;
}
function shiftedPalette(config: Record<string, string | number | boolean>, time: number): RGB[] {
  const preset = PALETTES.find(p=>p.value===readString(config,'palette','aurora')) ?? PALETTES[0];
  const source = ['stop1','stop2','stop3','stop4'].map((key,i)=>readString(config,key,preset.colours[i]!));
  const hue = readNumber(config,'hueShift',0) + (readBoolean(config,'autoHue',false) ? time*0.035 : 0);
  return source.map(colour=>{
    const [h,s,l]=rgbToHsl(rgb(colour));
    return hslToRgb([((h+hue)%1+1)%1,s,l]);
  });
}
function addSmoothStops(gradient: CanvasGradient, colours: RGB[], space: string, gamma: number): void {
  const segments = 3;
  const count = colours.length;
  for (let i=0;i<count-1;i++) {
    for(let j=0;j<segments;j++) {
      const local=j/segments;
      const position=(i+local)/(count-1);
      const t=gamma===1?local:local**gamma;
      gradient.addColorStop(position,hex(interpolate(colours[i]!,colours[i+1]!,t,space)));
    }
  }
  gradient.addColorStop(1,hex(colours[count-1]!));
}
function makeGradient(
  ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number,
  mode: string, angle: number, colours: RGB[], space: string, gamma: number,
): CanvasGradient {
  const cx=x+w/2, cy=y+h/2;
  let gradient: CanvasGradient;
  if (mode==='radial') gradient=ctx.createRadialGradient(cx,cy,0,cx,cy,Math.max(w,h)*0.72);
  else if (mode==='conical' && typeof ctx.createConicGradient==='function') gradient=ctx.createConicGradient(angle,cx,cy);
  else {
    const dx=Math.cos(angle)*w*0.58, dy=Math.sin(angle)*h*0.58;
    gradient=ctx.createLinearGradient(cx-dx,cy-dy,cx+dx,cy+dy);
  }
  addSmoothStops(gradient,colours,space,gamma);
  return gradient;
}

export const TEXT_GRAD_EFFECT: LyricRenderer = {
  kind: 'lyric',
  id: 'text-grad',
  name: 'TextGrad',
  description: 'Procedural per-character gradients with live text tracking, colour-space blending and staggered motion.',
  category: 'Typography',
  previewCycle: 7,
  controls: [
    { key:'palette', label:'Palette', type:'select', default:'aurora', options:PALETTES.map(p=>({value:p.value,label:p.label})), group:'Colour Lab' },
    { key:'stop1', label:'Colour 1', type:'color', default:'#55f5d0', group:'Colour Lab' },
    { key:'stop2', label:'Colour 2', type:'color', default:'#4c8dff', group:'Colour Lab' },
    { key:'stop3', label:'Colour 3', type:'color', default:'#c26cff', group:'Colour Lab' },
    { key:'stop4', label:'Colour 4', type:'color', default:'#ff77b7', group:'Colour Lab' },
    { key:'blend', label:'Blend space', type:'select', default:'oklab', options:[{value:'rgb',label:'RGB'},{value:'hsl',label:'HSL'},{value:'oklab',label:'Oklab'}], group:'Colour Lab' },
    { key:'gamma', label:'Gamma', type:'slider', min:0.5, max:2.5, step:0.05, default:1, group:'Colour Lab' },
    { key:'hueShift', label:'Hue shift', type:'slider', min:-0.5, max:0.5, step:0.005, default:0, group:'Colour Lab' },
    { key:'autoHue', label:'Animate hue', type:'switch', default:false, group:'Colour Lab' },
    { key:'mode', label:'Gradient mode', type:'select', default:'linear', options:[{value:'linear',label:'Linear'},{value:'radial',label:'Radial'},{value:'conical',label:'Conical'}], group:'Gradient' },
    { key:'angle', label:'Angle', type:'slider', min:0, max:360, step:1, default:25, format:(v:number)=>`${Math.round(v)}°`, group:'Gradient' },
    { key:'motion', label:'Motion', type:'select', default:'sweep', options:[{value:'none',label:'Still'},{value:'sweep',label:'Gradient sweep'},{value:'reveal',label:'Character reveal'}], group:'Animation' },
    { key:'staggerBy', label:'Stagger by', type:'select', default:'character', options:[{value:'character',label:'Character'},{value:'word',label:'Word'},{value:'line',label:'Line'}], group:'Animation' },
    { key:'stagger', label:'Stagger', type:'slider', min:0, max:0.3, step:0.005, default:0.055, format:(v:number)=>`${Math.round(v*1000)} ms`, group:'Animation' },
    { key:'speed', label:'Animation speed', type:'slider', min:0, max:2, step:0.01, default:0.55, format:(v:number)=>`${v.toFixed(2)}×`, group:'Animation' },
    { key:'stroke', label:'Gradient stroke', type:'switch', default:false, group:'Stroke & Fill' },
    { key:'strokeWidth', label:'Stroke width', type:'slider', min:0.5, max:8, step:0.25, default:1.5, group:'Stroke & Fill' },
    { key:'fill', label:'Gradient fill', type:'switch', default:true, group:'Stroke & Fill' },
    { key:'blendAmount', label:'Gradient blend', type:'slider', min:0, max:1, step:0.01, default:1, group:'Stroke & Fill' },
  ],
  defaultConfig: {
    palette:'aurora', stop1:'#55f5d0', stop2:'#4c8dff', stop3:'#c26cff', stop4:'#ff77b7',
    blend:'oklab', gamma:1, hueShift:0, autoHue:false, mode:'linear', angle:25,
    motion:'sweep', staggerBy:'character', stagger:0.055, speed:0.55,
    stroke:false, strokeWidth:1.5, fill:true, blendAmount:1,
  },
  draw(frame) {
    const prepared=prepareLine(frame,{maxWidthFraction:0.88,maxLines:4});
    if(!prepared.visible) return;
    const {ctx,width,typography,reduceMotion,time}=frame;
    const {layout}=prepared;
    const weight=nearestWeight(typography.familyId,typography.weight);
    ctx.font=fontSpec(layout.sizePx,weight,prepared.stack);
    const totalWidth=Math.max(1,...layout.lines.map(text=>measureTracked(ctx,text,layout.trackingPx).width));
    const top=prepared.anchor-layout.totalHeight/2;
    const palette=shiftedPalette(frame.config,time);
    const space=readString(frame.config,'blend','oklab');
    const mode=readString(frame.config,'mode','linear');
    const motion=reduceMotion?'none':readString(frame.config,'motion','sweep');
    const speed=readNumber(frame.config,'speed',0.55);
    const stagger=readNumber(frame.config,'stagger',0.055);
    const staggerBy=readString(frame.config,'staggerBy','character');
    const angleBase=readNumber(frame.config,'angle',25)*Math.PI/180;
    const gamma=readNumber(frame.config,'gamma',1);
    const blendAmount=readNumber(frame.config,'blendAmount',1);
    const drawFill=readBoolean(frame.config,'fill',true);
    const drawStroke=readBoolean(frame.config,'stroke',false);
    const strokeWidth=readNumber(frame.config,'strokeWidth',1.5)*layout.sizePx/100;
    const spaceWidth=ctx.measureText(' ').width+layout.trackingPx;
    const lineWidths=layout.lines.map(text=>measureTracked(ctx,text,layout.trackingPx).width);
    let charIndex=0, wordIndex=0;
    const wordCounts=layout.lines.map(text=>text.trim()?text.trim().split(/\s+/).length:0);
    const totalWords=wordCounts.reduce((a,b)=>a+b,0);
    const maxChars=layout.lines.reduce((a,text)=>a+Array.from(text).length,0);
    layout.lines.forEach((textLine,lineIndex)=>{
      const glyphs=Array.from(textLine);
      const lineWidth=lineWidths[lineIndex]??0;
      let cursor=alignmentX(typography.align,width)-lineWidth*(typography.align==='center'?0.5:typography.align==='right'?1:0);
      const baseline=top+layout.lineHeightPx*(lineIndex+0.5)+layout.sizePx*0.34;
      let inWord=false;
      glyphs.forEach((glyph,glyphIndex)=>{
        const metrics=ctx.measureText(glyph);
        const advance=metrics.width+layout.trackingPx;
        const isSpace=/\s/.test(glyph);
        if(!isSpace&&!inWord) { wordIndex+=1; inWord=true; }
        if(isSpace) inWord=false;
        const x=cursor, y=baseline;
        if(!isSpace&&glyph.trim()){
          const bounds=Math.max(1,metrics.actualBoundingBoxAscent+metrics.actualBoundingBoxDescent||layout.sizePx);
          const glyphX=x-1, glyphY=y-(metrics.actualBoundingBoxAscent||layout.sizePx*0.72);
          const glyphW=Math.max(2,metrics.width+2), glyphH=Math.max(2,bounds+2);
          const unit=staggerBy==='line'?lineIndex:staggerBy==='word'?wordIndex-1:charIndex;
          const delay=unit*stagger;
          const localTime=Math.max(0,time-prepared.lineStartMs/1000-delay);
          const phase=motion==='none'?0:localTime*speed;
          const reveal=motion==='reveal'?clamp(localTime/0.32):1;
          const angle=angleBase+(motion==='sweep'?phase*0.65:phase*0.12);
          const shifted=palette.map((colour,i)=>interpolate(colour,palette[(i+1)%palette.length]!,clamp(phase*0.08,0,0.35),space));
          const gradient=makeGradient(ctx,glyphX,glyphY,glyphW,glyphH,mode,angle,shifted,space,gamma);
          ctx.save();
          ctx.globalAlpha*=reveal;
          if(drawFill){
            ctx.globalAlpha*=blendAmount;
            ctx.fillStyle=gradient;
            ctx.fillText(glyph,x,y);
          }
          if(drawStroke){
            ctx.globalAlpha=clamp(reveal);
            ctx.lineWidth=strokeWidth;
            ctx.lineJoin='round';
            ctx.strokeStyle=gradient;
            ctx.strokeText(glyph,x,y);
          }
          ctx.restore();
          charIndex+=1;
        }
        cursor+=advance;
      });
    });
  },
};
