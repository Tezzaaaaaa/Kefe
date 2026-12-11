/* KEFE Dot Matrix — lyrics built from a precise grid of luminous circles and squares. */
(() => {
  'use strict';
  const U = window.kefeEffectUtils;
  const E = window.kefeEffects = window.kefeEffects || {};
  if (!U) { console.error('[dot-matrix] effects/core.js is required'); return; }
  const clamp = U.clamp;
  const SETTINGS_KEY = 'kefe.dot-matrix.settings';
  const defaults = { shape:'mixed', density:14, motion:42, reveal:'full' };
  const readSettings = () => {
    try { return {...defaults,...JSON.parse(localStorage.getItem(SETTINGS_KEY)||'{}')}; }
    catch (_) { return {...defaults}; }
  };
  window.kefeDotMatrixSettings = readSettings();
  function font(ctx,size,style) {
    const c=window.KEFE_TYPE?.effects?.dotmatrix||{};
    U.setFont(ctx,c.family||style?.kefeMotionFont||'Arial',size,c.weight||900);
  }
  function rowsFor(ctx,text,size,maxWidth,maxHeight,style) {
    const words=String(text||'').trim().split(/\s+/u).filter(Boolean),rows=[];
    const build=()=>{
      rows.length=0;let row='';
      for(const word of words){
        const candidate=row?row+' '+word:word;
        if(row&&ctx.measureText(candidate).width>maxWidth){rows.push(row);row=word;}
        else row=candidate;
      }
      if(row)rows.push(row);
    };
    const lineHeight=size*((window.KEFE_TYPE?.effects?.dotmatrix||{}).lineHeight||1.02);
    build();
    /* Shrink until the block fits and the longest word fits on one row; words are never split. */
    const wide=()=>words.some(word=>ctx.measureText(word).width>maxWidth);
    while((rows.length*size*((window.KEFE_TYPE?.effects?.dotmatrix||{}).lineHeight||1.02)>maxHeight||wide())&&size>8){
      size=Math.max(8,size-1);font(ctx,size,style);build();
    }
    return {rows:[...rows],size};
  }
  const maskCache=new Map();
  function drawDots(ctx,w,h,item,time,settings,style) {
    const line=String(item.line.text||'').replace(/\s+/g,' ').trim();if(!line)return;
    const c=window.KEFE_TYPE?.effects?.dotmatrix||{},base=Number(item.line.fontSize)||(Number(style?.fontSize)?Number(style.fontSize)*1.38:Math.min(w,h)*.18);
    const safe=U.safeArea?.(w,h)||{left:w*.05,top:h*.05,width:w*.9,height:h*.9};
    const padding=Math.max(8,Math.min(w,h)*.012);
    const safeLeft=safe.left+padding,safeTop=safe.top+padding;
    const safeWidth=Math.max(1,safe.width-padding*2),safeHeight=Math.max(1,safe.height-padding*2);
    const size=Math.min(base,Math.min(w,h)*.24),maxWidth=safeWidth;
    font(ctx,size,style);const layout=rowsFor(ctx,line,size,maxWidth,safeHeight,style);font(ctx,layout.size);
    const lineH=layout.size*(c.lineHeight||1.02),blockH=layout.rows.length*lineH,top=safeTop+(safeHeight-blockH)/2+lineH/2;
    /* Grid spacing follows the type size once text has to shrink, so letters stay legible. */
    const spacing=Math.max(3,Math.min(30,Number(settings.density)||14,layout.size/11)),radius=spacing*.38;
    const maskKey=[w,h,ctx.font,safeLeft,safeTop,safeWidth,safeHeight,layout.rows.join('|')].join('~');
    let cached=maskCache.get(maskKey);
    if(!cached){
      const mask=document.createElement('canvas');mask.width=Math.max(1,Math.ceil(w));mask.height=Math.max(1,Math.ceil(h));
      const m=mask.getContext('2d',{willReadFrequently:true});m.font=ctx.font;m.textAlign='center';m.textBaseline='middle';m.fillStyle='#fff';
      layout.rows.forEach((row,i)=>m.fillText(row,safeLeft+safeWidth/2,top+i*lineH));
      cached={width:mask.width,height:mask.height,data:m.getImageData(0,0,mask.width,mask.height).data};
      maskCache.set(maskKey,cached);if(maskCache.size>8)maskCache.delete(maskCache.keys().next().value);
    }
    const mask=cached,data=cached.data;
    const words=U.wordsFor(item.line,item.next),progress=U.sungProgress(words,time);
    const motion=clamp(Number(settings.motion)/100),reveal=settings.reveal==='sung';
    const lineStart=Number(item.line.time)||0;
    ctx.save();const baseAlpha=ctx.globalAlpha*clamp(item.alpha);ctx.globalAlpha=baseAlpha;ctx.fillStyle=(style?.textColor&&!/^#f{3}(f{3})?$/i.test(style.textColor))?style.textColor:(c.color||'#fff');
    const cols=Math.ceil(w/spacing),rows=Math.ceil(h/spacing),beat=Math.sin(time*8.8)*.5+.5;
    for(let gy=0;gy<rows;gy++)for(let gx=0;gx<cols;gx++){
      const x=gx*spacing+spacing/2,y=gy*spacing+spacing/2;
      const ix=Math.min(mask.width-1,Math.max(0,Math.round(x))),iy=Math.min(mask.height-1,Math.max(0,Math.round(y)));
      if(data[(iy*mask.width+ix)*4+3]<90)continue;
      const cellProgress=(gx/Math.max(1,cols-1));
      const wave=(Math.sin(gy*.32-time*3.4)+1)*.5;
      const active=reveal?clamp((progress-cellProgress+.12)/.2):1;
      if(active<=.01)continue;

      /* Each target dot starts as a small, scattered particle, then gathers into
         the sampled letterform. A stable cell seed keeps the movement deterministic
         across preview redraws and offline export frames. */
      const seed=Math.sin((gx+1)*12.9898+(gy+1)*78.233+(Number(item.index)||0)*37.719)*43758.5453;
      const seed2=Math.sin((gx+1)*39.3467+(gy+1)*11.135+(Number(item.index)||0)*19.913)*24634.6345;
      const seed3=Math.sin((gx+1)*73.156+(gy+1)*31.417+(Number(item.index)||0)*53.117)*56445.2341;
      const random=seed-Math.floor(seed),randomX=seed2-Math.floor(seed2),randomY=seed3-Math.floor(seed3);
      const delay=random*.22;
      const form=U.smoother((time-lineStart-delay)/.58);
      const fromX=x+(randomX-.5)*spacing*4.2,fromY=y+(randomY-.5)*spacing*4.2;
      const drawX=fromX+(x-fromX)*form,drawY=fromY+(y-fromY)*form;
      const pulse=1+motion*(.12*beat+.08*wave);
      const r=radius*(.58+.42*form)*pulse;
      const mixed=settings.shape==='mixed',square=settings.shape==='square'||(mixed&&((gx+gy)%2===0));
      ctx.globalAlpha=baseAlpha*active*(.2+.8*form)*(.82+.18*wave);
      const lit=ctx.globalAlpha;ctx.globalAlpha=lit*.16;ctx.beginPath();ctx.arc(drawX,drawY,r*2.1,0,Math.PI*2);ctx.fill();ctx.globalAlpha=lit;
      if(square){ctx.fillRect(drawX-r,drawY-r,r*2,r*2);}
      else{ctx.beginPath();ctx.arc(drawX,drawY,r,0,Math.PI*2);ctx.fill();}
    }
    ctx.restore();
  }
  E.dotmatrix=(ctx,w,h,style,lines,time)=>{
    if(!Array.isArray(lines)||!lines.length)return;
    const settings=window.kefeDotMatrixSettings||defaults;
    ctx.save();
    /* Unlit lamps: a faint full grid behind the lit dots is what sells a real LED board. */
    const spacingOff=Math.max(3,Math.min(30,Number(settings.density)||14));
    ctx.fillStyle='rgba(255,255,255,.07)';ctx.beginPath();
    for(let y=spacingOff/2;y<h;y+=spacingOff)for(let x=spacingOff/2;x<w;x+=spacingOff){ctx.moveTo(x+spacingOff*.16,y);ctx.arc(x,y,spacingOff*.16,0,Math.PI*2);}
    ctx.fill();
    U.lineStack(lines,Number(time)||0,.22,.2).forEach(item=>drawDots(ctx,w,h,item,Number(time)||0,settings,style));
    ctx.restore();
  };
  function mountControls(){
    const gallery=document.getElementById('lyricEffectOptions');if(!gallery||document.getElementById('kefeDotMatrixControls'))return;
    const host=document.createElement('div');host.className='kefe-text-swap-settings';host.id='kefeDotMatrixControls';
    const controls=[
      ['shape','Cell shape',[['mixed','Mixed circles + squares'],['circle','Circles'],['square','Squares']]],
      ['density','Grid spacing',[['10','Dense'],['14','Balanced'],['18','Open'],['22','Sparse']]],
      ['motion','Audio / motion intensity',[['0','Still'],['25','Subtle'],['50','Reactive'],['85','Strong']]],
      ['reveal','Lyric reveal',[['sung','Sung left-to-right'],['full','Form full line']]]
    ];
    controls.forEach(([key,label,options])=>{
      const wrap=document.createElement('label');wrap.className='kefe-dot-matrix-control';
      const title=document.createElement('span');title.textContent=label;
      const select=document.createElement('select');select.className='kefe-select';select.dataset.setting=key;select.setAttribute('aria-label',label);
      options.forEach(([value,text])=>{const opt=document.createElement('option');opt.value=value;opt.textContent=text;select.appendChild(opt);});
      select.value=String(window.kefeDotMatrixSettings[key]??defaults[key]);
      select.addEventListener('change',()=>{window.kefeDotMatrixSettings[key]=key==='density'||key==='motion'?Number(select.value):select.value;try{localStorage.setItem(SETTINGS_KEY,JSON.stringify(window.kefeDotMatrixSettings));}catch(_){}window.kefeLyrics?.redraw?.();});
      wrap.append(title,select);host.appendChild(wrap);
    });
    gallery.insertAdjacentElement('afterend',host);
    const sync=()=>{host.hidden=document.querySelector('.kefe-lyric-effect-option.active')?.dataset.effect!=='dotmatrix';};
    window.addEventListener('kefe-effect-change',sync);sync();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mountControls,{once:true});else mountControls();
})();
