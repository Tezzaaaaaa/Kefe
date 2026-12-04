(() => {
  'use strict';

    /* Persistent selection confirmation: apply feedback to controls without changing their values or behaviour. */
  document.addEventListener('change', event => {
    const control = event.target;
    if (!(control instanceof HTMLElement) || !control.matches('input, select, textarea')) return;
    if (control.type === 'file') return;
    control.classList.add('kefe-control-confirmed');
    const container = control.closest('.kefe-background-effect-control, .kefe-visualiser-control-group, .kefe-font-card, .kefe-line, .kefe-timing-editor, .kefe-song-details, .kefe-step, .kefe-form > div');
    if (container) container.classList.add('kefe-confirmed-container');
  });
  document.addEventListener('input', event => {
    const control = event.target;
    if (!(control instanceof HTMLElement) || !control.matches('input:not([type="file"]), select, textarea')) return;
    control.classList.add('kefe-control-confirmed');
    const container = control.closest('.kefe-background-effect-control, .kefe-visualiser-control-group, .kefe-font-card, .kefe-line, .kefe-timing-editor, .kefe-song-details, .kefe-step, .kefe-form > div');
    if (container) container.classList.add('kefe-confirmed-container');
  });


  /* Shared accessible alert surface for actionable editor feedback. */
  (() => {
    let host;
    const icons={default:'info',info:'info',success:'check-circle',warning:'alert-triangle',destructive:'x-circle'};
    window.kefeAlert=(message,options={})=>{
      const variant=Object.hasOwn(icons,options.variant)?options.variant:'info';
      if(!host){host=document.createElement('div');host.className='kefe-alert-stack';host.setAttribute('aria-label','Notifications');document.body.appendChild(host);}
      const item=document.createElement('section');item.className='kefe-alert kefe-alert-'+variant;item.setAttribute('role',variant==='warning'||variant==='destructive'?'alert':'status');item.setAttribute('aria-live',variant==='warning'||variant==='destructive'?'assertive':'polite');
      const icon=document.createElement('span');icon.className='kefe-alert-icon';icon.setAttribute('aria-hidden','true');icon.innerHTML=window.kefeIcon?window.kefeIcon(icons[variant]):'<span data-kefe-icon="'+icons[variant]+'" aria-hidden="true"></span>';
      const content=document.createElement('div');content.className='kefe-alert-content';
      if(options.title){const title=document.createElement('strong');title.className='kefe-alert-title';title.textContent=String(options.title);content.appendChild(title);}
      const description=document.createElement('p');description.className='kefe-alert-description';description.textContent=String(message??'');content.appendChild(description);
      const close=document.createElement('button');close.type='button';close.className='kefe-alert-close';close.setAttribute('aria-label','Dismiss notification');close.innerHTML=window.kefeIcon?window.kefeIcon('close'):'<span data-kefe-icon="close" aria-hidden="true"></span>';
      let timer;const dismiss=()=>{clearTimeout(timer);item.classList.remove('is-visible');item.setAttribute('aria-hidden','true');setTimeout(()=>item.remove(),matchMedia('(prefers-reduced-motion: reduce)').matches?0:220);};
      close.addEventListener('click',dismiss);item.append(icon,content,close);host.appendChild(item);requestAnimationFrame(()=>item.classList.add('is-visible'));
      if(options.duration!==0)timer=setTimeout(dismiss,Math.max(2500,Number(options.duration)||6000));
      return {dismiss,element:item};
    };
  })();

  window.kefeEffects = window.kefeEffects || {};
  /* Fallback only: core.js owns the full utils (layoutText, wordProgress, sweepFill...). Overwriting them broke effects that read the global at call time. */
  window.kefeEffectUtils = window.kefeEffectUtils || {
    clamp(v,a=0,b=1){return Math.max(a,Math.min(b,Number(v)||0));},
    activeLine(lines,time){
      let index=-1;
      for(let i=0;i<lines.length;i++){if(time>=Number(lines[i].time||0))index=i;else break;}
      if(index<0)return null;
      return {index,line:lines[index],next:lines[index+1]||null};
    },
    lineProgress(line,time){
      const start=Number(line?.time)||0;
      const end=Math.max(start+.3,Number(line?.endTime)||start+3);
      const enter=this.clamp((time-start)/.35),exit=this.clamp((end-time)/.35);
      return {opacity:Math.min(enter,exit),enter,exit};
    },
    wordsFor(line,next){
      if(Array.isArray(line?.words)&&line.words.length)return line.words;
      const text=String(line?.text||'').trim();
      if(!text)return [];
      const tokens=text.split(/\s+/).filter(Boolean);
      const start=Number(line?.time)||0;
      const end=Number(line?.endTime)||Number(next?.time)||start+3;
      const step=Math.max(.08,(end-start)/tokens.length);
      return tokens.map((text,i)=>({text,time:start+i*step,endTime:start+(i+1)*step}));
    },
    setContractFont(ctx,id,size){
      const c=window.KEFE_TYPE?.effects?.[id]||{};
      ctx.font=`${c.weight||700} ${Math.max(18,size)}px "${c.family||'Open Sans'}",system-ui,sans-serif`;
    }
  };

  const fontSelect=document.getElementById('fontOverride');
  const fontOptions=document.getElementById('kefeFontOptions');
  const baseFonts=[
    ...Object.values(window.KEFE_TYPE?.families||{}),
    'Kefe Tracklist Cursive',
    'Arial','Arial Narrow','Helvetica','Helvetica Neue','Verdana','Tahoma',
    'Trebuchet MS','Georgia','Times New Roman','Garamond','Palatino Linotype',
    'Impact','Courier New',
    'system-ui','ui-sans-serif','ui-serif','ui-monospace','ui-rounded',
    '-apple-system','BlinkMacSystemFont','Segoe UI','Roboto','Oxygen',
    'Ubuntu','Cantarell','Noto Sans','Noto Serif','Liberation Sans',
    'Liberation Serif','DejaVu Sans','DejaVu Serif',
    'sans-serif','serif','monospace','cursive','fantasy'
  ];
  const availableFonts=[...new Set(baseFonts)];
  availableFonts.forEach(f=>{
    const o=document.createElement('option');
    o.value=f;o.textContent=f;o.style.fontFamily='"'+f+'",sans-serif';
    fontSelect.appendChild(o);
  });
  function syncFontOptions(){
    if(!fontOptions)return;
    const selected=fontSelect.value;
    fontOptions.querySelectorAll('[data-font]').forEach(button=>{
      const active=button.dataset.font===selected;
      button.classList.toggle('active',active);
      button.setAttribute('aria-pressed',String(active));
    });
  }
  function addFontOption(value,label,family){
    if(!fontOptions)return;
    const button=document.createElement('button');
    button.type='button';
    button.className='kefe-font-option';
    button.dataset.font=value;
    button.setAttribute('aria-label',value?('Use '+label+' font'):'Use the selected lyric effect font');
    button.setAttribute('aria-pressed','false');
    const sample=document.createElement('span');
    sample.className='kefe-font-option-sample';
    sample.textContent='Aa';
    sample.style.fontFamily=family;
    const name=document.createElement('span');
    name.className='kefe-font-option-name';
    name.textContent=label;
    button.append(sample,name);
    button.addEventListener('click',()=>{
      fontSelect.value=value;
      fontSelect.dispatchEvent(new Event('change',{bubbles:true}));
      syncFontOptions();
    });
    fontOptions.appendChild(button);
  }
  addFontOption('','Effect default','inherit');
  availableFonts.forEach(f=>addFontOption(f,f,'"'+f+'",sans-serif'));
  syncFontOptions();
  fontSelect.addEventListener('change',syncFontOptions);

  const effectDefinitions=Array.isArray(window.KEFE_EFFECTS)?window.KEFE_EFFECTS.map(e=>[e.key,e.label]):[];

  let state={effect:'apple',fontOverride:'',lines:[],appleLines:[],time:0};
  const canvas=document.getElementById('kefeCanvas'),ctx=canvas?.getContext?.('2d')||null;
  if(!canvas||!ctx){
    window.kefeResilience?.panelError('effects',{id:'kefe-main-canvas',title:'Preview canvas unavailable',message:'2D canvas rendering could not start in this browser.'});
    window.kefeAlert?.('The main preview canvas could not start in this browser.',{variant:'destructive',title:'Canvas unavailable'});
  }
  const lyricsInput=document.getElementById('lyricsInput');
  const audio=document.getElementById('kefeAudio'),range=document.getElementById('kefeTime');
  const video=document.createElement('video');
  video.preload='metadata'; video.muted=true; video.playsInline=true; video.style.display='none'; document.body.appendChild(video);
  window.kefeGetProjectVideo=()=>video;
  let mediaObjectUrl=''; let embeddedArtworkObjectUrl=''; let activeUploadToken=0;
  let previewAspectRatio='16:9';
  let titleArtImage=null,titleCardShownFor='';
  let titleArtworkRequest=0,titleArtworkTimer=null;
  const failedTitleArtworkUrls=new Set();
  window.kefeGetAlbumArt=()=>titleArtImage;
  const songTitle=document.getElementById('songTitle'),songArtist=document.getElementById('songArtist'),songAlbum=document.getElementById('songAlbum'),songYear=document.getElementById('songYear');
  const previewStage=document.querySelector('.kefe-stage');
  const timeNow=document.getElementById('timeNow'),timeEnd=document.getElementById('timeEnd'),playhead=document.getElementById('playhead');

  function normalizeArtworkUrl(url,size='600x600bb'){
    const value=String(url||'').trim();
    if(!value)return '';
    return value.replace(/^http:/i,'https:').replace(/\d+x\d+bb(?=[.-])/i,size);
  }

  function ensureEmbeddedArtworkOption(track){
    let label=document.getElementById('kefeEmbeddedArtworkOption');
    if(!label){
      label=document.createElement('label');label.id='kefeEmbeddedArtworkOption';label.className='kefe-embedded-art-option';
      label.innerHTML='<input type="checkbox" id="kefeUseEmbeddedArtwork"><span>Use artwork embedded in uploaded audio</span>';
      track.appendChild(label);

      label.querySelector('input').addEventListener('change',event=>{
        if(!songAlbum.dataset.embeddedArtUrl)return;
        if(event.target.checked){songAlbum.dataset.artUrl=songAlbum.dataset.embeddedArtUrl;}
        else{delete songAlbum.dataset.artUrl;}
        updateTitleCard();
        if(!event.target.checked)scheduleTitleArtworkLookup();
      });
    }
    const checkbox=label.querySelector('input');
    const available=!!songAlbum.dataset.embeddedArtUrl;
    label.hidden=!available;
    checkbox.checked=available&&songAlbum.dataset.artUrl===songAlbum.dataset.embeddedArtUrl;
  }
  function updateMediaTrack(){
    const track=document.getElementById('kefeMediaTrack');
    const art=document.getElementById('kefeMediaTrackArt');
    const fallback=document.getElementById('kefeMediaTrackFallback');
    const title=document.getElementById('kefeMediaTrackTitle');
    const artist=document.getElementById('kefeMediaTrackArtist');
    const album=document.getElementById('kefeMediaTrackAlbum');
    const year=document.getElementById('kefeMediaTrackYear');
    if(!track||!art||!fallback||!title||!artist||!album||!year)return;
    ensureEmbeddedArtworkOption(track);
    const song=songTitle.value.trim();
    const cover=songAlbum.dataset.artUrl||'';
    title.textContent=song||'Untitled';
    artist.textContent=songArtist.value.trim()||'Unknown artist';
    album.textContent=songAlbum.value.trim()||'';
    year.textContent=songYear.value.trim()||'';
    art.innerHTML='';
    if(cover){
      const image=document.createElement('img');
      image.src=normalizeArtworkUrl(cover);
      image.alt='';
      image.onerror=()=>{image.remove();art.appendChild(fallback);};
      art.appendChild(image);
    }else{
      art.appendChild(fallback);
    }
    track.hidden=!song;
    const suggestions=document.getElementById('kefeSuggestions');
    if(suggestions)suggestions.hidden=!song;
  }
  function applyPickedTrack(item,{preferEmbeddedArtwork=false}={}){
    songTitle.value=item.trackName||'';
    songArtist.value=item.artistName||'';
    songAlbum.value=item.collectionName||'';
    songYear.value=item.releaseDate?String(item.releaseDate).slice(0,4):'';
    /* Explicit carousel selection wins; automatic identification preserves embedded file artwork. */
    songAlbum.dataset.artUrl=preferEmbeddedArtwork&&songAlbum.dataset.embeddedArtUrl? songAlbum.dataset.embeddedArtUrl:normalizeArtworkUrl(item.artworkUrl100);
    songAlbum.dataset.trackDuration=item.trackTimeMillis?String(Math.round(Number(item.trackTimeMillis)/1000)):'';
    songAlbum.dataset.platformId=item.trackId?String(item.trackId):'';
    const mediaTrack=document.getElementById('kefeMediaTrack');
    if(mediaTrack)mediaTrack.classList.add('is-identified');
    updateMediaTrack();
    updateTitleCard();
    if(!songAlbum.dataset.artUrl)scheduleTitleArtworkLookup();
    clearManualNotice();
    const panel=document.getElementById('kefeSuggestions'),list=document.getElementById('kefeSuggestionList');
    if(panel)panel.hidden=true;
    if(list)list.innerHTML='';
    return loadAutomaticLyrics();
  }
  window.kefeConfirmTrackIdentification=item=>{
    const identification=uploadedTrackIdentification;
    const key=item&&trackIdentityKey(item);
    if(!mediaObjectUrl||!identification||identification.uploadId!==mediaObjectUrl||!item||!identification.candidateKeys.has(key)||!isConfidentMatch(item,identification.meta,identification.duration)){
      setLyricsStatus('This result does not confidently match the uploaded audio. No track details were changed.');
      return false;
    }
    applyPickedTrack(item,{preferEmbeddedArtwork:true});
    setLyricsStatus('Track identification confirmed: '+item.trackName+' by '+item.artistName+'.');
    return true;
  };
  window.kefeUseLocalUpload=item=>{
    if(!item?._kefeLocalUpload)return;
    songTitle.value=item.trackName||item.fileName||'';
    songArtist.value=item.artistName||'';
    songAlbum.value=item.collectionName||'';
    songYear.value=item.releaseDate?String(item.releaseDate).slice(0,4):'';
    delete songAlbum.dataset.artUrl;delete songAlbum.dataset.platformId;delete songAlbum.dataset.trackDuration;
    if(Number(item.durationSeconds)>0)songAlbum.dataset.trackDuration=String(Math.round(Number(item.durationSeconds)));
    const mediaTrack=document.getElementById('kefeMediaTrack');
    if(mediaTrack)mediaTrack.classList.remove('is-identified');
    updateMediaTrack();updateTitleCard();
    if(!songAlbum.dataset.artUrl)scheduleTitleArtworkLookup();
    clearManualNotice();
    if(songTitle.value.trim()&&songArtist.value.trim())return loadAutomaticLyrics();
  };
  function renderSongSuggestions(results,opts={}){
    const panel=document.getElementById('kefeSuggestions');
    const list=document.getElementById('kefeSuggestionList');
    const status=document.getElementById('kefeSuggestionsStatus');
    if(!panel||!list||!status)return;
    list.innerHTML='';
    const items=Array.isArray(results)?results:[];
    const message=opts.statusMessage||(opts.excludeCurrent?(items.length?'Other matches':'No other matches'):(items.length?'Select the correct song':'No matches found'));
    status.textContent=message;
    panel.hidden=true;
    if(window.kefeCarousel)window.kefeCarousel.showMatches(items,message,opts.query||[songTitle.value.trim(),songArtist.value.trim()].filter(Boolean).join(' '));
    items.forEach(item=>{
      const button=document.createElement('button');
      button.type='button';
      button.className='kefe-suggestion';
      const art=document.createElement('div');
      art.className='kefe-suggestion-art';
      const image=document.createElement('img');
      image.src=(item.artworkUrl100||'').replace(/100x100bb\.(jpg|jpeg|png)$/i,'200x200bb.$1');
      image.alt='';
      art.appendChild(image);
      const copy=document.createElement('div');
      copy.className='kefe-suggestion-copy';
      const name=document.createElement('div');
      name.className='kefe-suggestion-name';
      name.textContent=item.trackName||'Untitled';
      const artist=document.createElement('div');
      artist.className='kefe-suggestion-artist';
      artist.textContent=item.artistName||'Unknown artist';
      const album=document.createElement('div');
      album.className='kefe-suggestion-album';
      album.textContent=item.collectionName||'';
      copy.append(name,artist,album);
      button.append(art,copy);
      button.addEventListener('click',()=>window.kefeConfirmTrackIdentification(item));
      list.appendChild(button);
    });
  }
  function publishMotionArtwork(image,cover){
    const embedded=!!cover&&songAlbum.dataset.embeddedArtUrl===cover;
    const source=embedded?'uploaded-audio':songAlbum.dataset.platformId?'selected-song':'track-metadata';
    window.dispatchEvent(new CustomEvent('kefe-album-artwork-changed',{detail:{
      image:image||null,source,title:songTitle.value.trim(),artist:songArtist.value.trim(),album:songAlbum.value.trim()
    }}));
  }
  function updateTitleCard(){
    updateMediaTrack();
    const cover=songAlbum.dataset.artUrl||'';
    const requestCover=cover;
    titleArtImage=null;
    if(cover){
      const image=new Image();
      image.crossOrigin='anonymous';
      image.onload=()=>{
        if(songAlbum.dataset.artUrl!==requestCover||!image.naturalWidth)return;
        titleArtImage=image;
        publishMotionArtwork(image,requestCover);
        draw();
      };
      image.onerror=()=>{
        if(songAlbum.dataset.artUrl===requestCover){
          failedTitleArtworkUrls.add(normalizeArtworkUrl(requestCover));
          delete songAlbum.dataset.artUrl;
          titleArtImage=null;
          publishMotionArtwork(null,'');
          scheduleTitleArtworkLookup();
        }
        draw();
      };
      image.src=normalizeArtworkUrl(cover);
    }else{
      publishMotionArtwork(null,'');
    }
    draw();
  }
  function scheduleTitleArtworkLookup(meta={title:songTitle.value.trim(),artist:songArtist.value.trim(),album:songAlbum.value.trim()}){
    clearTimeout(titleArtworkTimer);
    const request=++titleArtworkRequest;
    const details={title:String(meta.title||'').trim(),artist:String(meta.artist||'').trim(),album:String(meta.album||'').trim()};
    if(!details.title&&!details.album)return;
    titleArtworkTimer=setTimeout(()=>{lookupTitleArtwork(details,request).catch(error=>console.warn('[KEFE title artwork]',error));},250);
  }
  function titleArtworkMatches(item,meta){
    const candidateTitle=normalizeSearchText(item.trackName),candidateAlbum=normalizeSearchText(item.collectionName),candidateArtist=normalizeSearchText(item.artistName);
    if(meta.title){
      const expected=normalizeSearchText(meta.title);
      if(!candidateTitle||(candidateTitle!==expected&&coreTitle(item.trackName)!==coreTitle(meta.title)))return false;
    }else if(meta.album){
      const expectedAlbum=normalizeSearchText(meta.album);
      if(!candidateAlbum||!(candidateAlbum===expectedAlbum||candidateAlbum.includes(expectedAlbum)||expectedAlbum.includes(candidateAlbum)))return false;
    }else return false;
    if(meta.artist){
      const expectedArtist=normalizeSearchText(meta.artist);
      if(!candidateArtist||!(candidateArtist===expectedArtist||candidateArtist.includes(expectedArtist)||expectedArtist.includes(candidateArtist)))return false;
    }
    if(!meta.title&&meta.album&&candidateAlbum){
      const expectedAlbum=normalizeSearchText(meta.album);
      if(!(candidateAlbum===expectedAlbum||candidateAlbum.includes(expectedAlbum)||expectedAlbum.includes(candidateAlbum)))return false;
    }
    return true;
  }
  async function lookupTitleArtwork(meta,request){
    if(!meta.title&&!meta.album)return false;
    const queries=[
      {term:[meta.title,meta.artist,meta.album].filter(Boolean).join(' '),entity:'song'},
      {term:[meta.title,meta.artist].filter(Boolean).join(' '),entity:'song'},
      {term:meta.title,entity:'song'},
      {term:meta.album,entity:'album'}
    ].filter((q,i,all)=>q.term&&all.findIndex(v=>v.term.toLowerCase()===q.term.toLowerCase()&&v.entity===q.entity)===i);
    const candidates=new Map();
    for(const query of queries){
      if(request!==titleArtworkRequest)return false;
      try{
        const response=await fetch('https://itunes.apple.com/search?term='+encodeURIComponent(query.term)+'&entity='+query.entity+'&limit=50&country=AU',{headers:{Accept:'application/json'}});
        if(!response.ok)continue;
        const payload=await response.json();
        for(const item of Array.isArray(payload.results)?payload.results:[]){
          const art=normalizeArtworkUrl(item.artworkUrl100);
          if(!art||failedTitleArtworkUrls.has(art))continue;
          const key=item.trackId!=null?'id:'+item.trackId:[normalizeSearchText(item.trackName||item.collectionName),normalizeSearchText(item.artistName),normalizeSearchText(item.collectionName)].join('|');
          if(!candidates.has(key))candidates.set(key,item);
        }
      }catch(error){console.warn('[KEFE artwork search]',query.entity,error?.name||error);}
      if([...candidates.values()].some(item=>titleArtworkMatches(item,meta)))break;
    }
    if(request!==titleArtworkRequest||songAlbum.dataset.artUrl)return false;
    const matches=[...candidates.values()].filter(item=>titleArtworkMatches(item,meta))
      .sort((a,b)=>rankTrack(b,meta,Number(audio.duration)||0)-rankTrack(a,meta,Number(audio.duration)||0));
    const best=matches[0];
    if(!best?.artworkUrl100)return false;
    songAlbum.dataset.artUrl=normalizeArtworkUrl(best.artworkUrl100);
    updateTitleCard();
    return true;
  }
  function clearTitleArtwork(){
    clearTimeout(titleArtworkTimer);
    titleArtworkRequest++;
    failedTitleArtworkUrls.clear();
    delete songAlbum.dataset.artUrl;
    titleArtImage=null;
    updateTitleCard();
  }
  function showTitleCard(){
    if(!audio.src)return;updateTitleCard();titleCardShownFor=mediaObjectUrl;draw();
  }
  function parseLyrics(){
    const model=window.kefeLyricModel;
    if(model){
      /* The model keeps word timing for lines whose text and start are unchanged, and understands enhanced LRC word tags. */
      const dur=Number(audio.duration);
      state.lines=model.parseText(lyricsInput.value,state.lines,{duration:Number.isFinite(dur)&&dur>0?dur:undefined});
    }else{
      const raw=lyricsInput.value.replace(/\r/g,'').split(/\n+/).map(s=>s.trim()).filter(Boolean);
      const synced=parseLrcText(raw.join('\n'));
      if(synced.length){
        state.lines=synced.map((line,i)=>({...line,endTime:synced[i+1]?.time||line.time+3}));
      }else{
        state.lines=raw.map((text,i)=>({text,time:i*3,endTime:(i+1)*3}));
      }
    }
    state.appleLines=state.lines.map(line=>({...line,end:Number.isFinite(line.endTime)?line.endTime:line.time+3}));
    previewStage.classList.toggle('is-empty',!(audio.currentSrc||audio.src||video.currentSrc||video.src)&&state.lines.length===0);
    window.dispatchEvent(new CustomEvent('kefe-lyrics-changed',{detail:{source:'text'}}));
    publishKefeLockScreen('update');
    draw();
  }
  function currentStyle(){
    const contract=window.KEFE_TYPE?.effects?.[state.effect]||{};
    return {
      effect:state.effect,
      fontSize:Math.min(canvas.width,canvas.height)*.13,textColor:'#fff',accentColor:'#ef3f38',
      flipcardsColor:'#fff',flipcardsAccent:'rgba(255,255,255,.25)',kefeMotionFont:state.fontOverride||contract.family||'Open Sans'
    };
  }
  window.addEventListener('kefe-effects-ready',()=>draw());
  /* Title card: Apple Music effect only.
     hold   – card centred before the two-second entrance
     move   – card recedes to its aspect-ratio-specific lyrics header
     header – header stays pinned above the lyrics; lyrics are only drawn from here on */
  function titlePhase(t){
    if(state.effect!=='apple'||!state.lines.length)return {mode:'off'};
    if(window.kefeSettings&&!window.kefeSettings.get('titleCard'))return {mode:'off'};
    if(!songTitle.value.trim()||!(t>=0))return {mode:'off'};
    const first=Number(state.lines[0]?.time);
    const last=state.lines[state.lines.length-1];
    const lastStart=Number(last?.time);
    const lastEnd=Number.isFinite(Number(last?.vocalEndTime)) ? Number(last.vocalEndTime) : Number(last?.endTime);
    const finalEnd=Number.isFinite(lastEnd) ? Math.max(lastEnd,lastStart+0.25) : lastStart+3;
    if(!Number.isFinite(first)||!Number.isFinite(lastStart))return {mode:'off'};
    const start=Math.max(0,first-2);
    if(t<start)return {mode:'hold',p:0};
    if(t<first){const x=(t-start)/Math.max(0.001,first-start);return {mode:'move',p:x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2};}
    if(t<=finalEnd)return {mode:'header',p:1};
    const returnDuration=Math.min(1.0,Math.max(0.55,(finalEnd-lastStart)*0.35));
    const x=Math.max(0,Math.min(1,(t-finalEnd)/returnDuration));
    const eased=x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2;
    return {mode:'return',p:1-eased};
  }
  /* Shared opening card for every non-Apple lyric effect. The lyrics keep their original
     timestamps underneath it; the card fades away rather than shifting the song timing. */
  function effectTitleCardPhase(t){
    if(state.effect==='apple'||state.effect==='none'||!lyricsEnabled||!(t>=0))return {mode:'off'};
    if(window.kefeSettings&&!window.kefeSettings.get('titleCard'))return {mode:'off'};
    if(!songTitle.value.trim()&&!songArtist.value.trim()&&!songAlbum.value.trim()&&!titleArtImage)return {mode:'off'};
    const hold=2.35,fade=.45;
    if(t<hold)return {mode:'hold',p:0,alpha:1};
    if(t<hold+fade)return {mode:'fade',p:0,alpha:1-(t-hold)/fade};
    return {mode:'off'};
  }
  function drawEffectTitleCardCanvas(ctx,w,h,t){
    const phase=effectTitleCardPhase(t);
    if(phase.mode==='off')return;
    ctx.save();
    ctx.globalAlpha*=Math.max(0,Math.min(1,phase.alpha));
    drawTitleCardCanvas(ctx,w,h,t,phase);
    ctx.restore();
  }
  function drawTitleCardTimer(ctx,w,h,t){
    const ph=titlePhase(t);
    if(ph.mode==='off'||ph.mode==='header'||ph.mode==='return')return;
    const first=Number(state.lines[0]?.time);
    if(!Number.isFinite(first)||first<=t)return;
    const progress=first>0?Math.max(0,Math.min(1,t/first)):1;
    const unit=Math.min(w,h),aspect=w/Math.max(1,h),landscape=aspect>=1.25;
    const barW=landscape?w*.24:w*.54,barH=Math.max(8,unit*.012);
    const centerX=w/2;
    const titleArt=unit*.34,titleGap=unit*.04;
    // Keep the cue anchored to its opening-card position; it must not follow the title-card morph.
    const barY=Math.min(h*.88,(h+titleArt+titleGap+unit*.20)/2+unit*.025);
    const y=barY+unit*.055;
    const x=centerX-barW/2;
    ctx.save();
    ctx.lineWidth=barH;
    ctx.lineCap='round';
    ctx.strokeStyle='rgba(255,255,255,.28)';
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+barW,y);ctx.stroke();
    ctx.strokeStyle='rgba(255,255,255,.9)';
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+barW*progress,y);ctx.stroke();
    ctx.restore();
  }
  /* Match the Apple opening countdown for every other lyric effect without changing Apple's renderer. */
  function drawEffectStartTimer(ctx,w,h,t){
    if(state.effect==='apple'||!lyricsEnabled||!state.lines.length)return;
    const first=Number(state.lines[0]?.time);
    if(!Number.isFinite(first)||first<=t)return;
    const progress=first>0?Math.max(0,Math.min(1,t/first)):1;
    const unit=Math.min(w,h),aspect=w/Math.max(1,h),landscape=aspect>=1.25;
    const barW=landscape?w*.24:w*.54,barH=Math.max(8,unit*.012);
    const centerX=w/2;
    const titleArt=unit*.34,titleGap=unit*.04;
    const barY=Math.min(h*.88,(h+titleArt+titleGap+unit*.20)/2+unit*.025);
    const y=barY+unit*.055;
    const x=centerX-barW/2;
    ctx.save();
    ctx.lineWidth=barH;
    ctx.lineCap='round';
    ctx.strokeStyle='rgba(255,255,255,.28)';
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+barW,y);ctx.stroke();
    ctx.strokeStyle='rgba(255,255,255,.9)';
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+barW*progress,y);ctx.stroke();
    ctx.restore();
  }
  const appleLayoutKey='kefe.apple-layout.v2';
  const createAppleLayout=()=>({lyrics:{x:0,y:0,scale:1},card:{x:0,y:0,scale:1}});
  const normalizeAppleLayout=(source,defaults=createAppleLayout())=>{
    for(const key of ['lyrics','card'])if(source?.[key])defaults[key]={x:Number(source[key].x)||0,y:Number(source[key].y)||0,scale:Math.max(.5,Math.min(2,Number(source[key].scale)||1))};
    return defaults;
  };
  const appleLayouts=(()=>{
    const layouts={'16:9':createAppleLayout(),'9:16':createAppleLayout(),'1:1':createAppleLayout()};
    try{
      const saved=JSON.parse(localStorage.getItem(appleLayoutKey)||'null');
      if(saved&&typeof saved==='object'){
        for(const ratio of Object.keys(layouts))if(saved[ratio])normalizeAppleLayout(saved[ratio],layouts[ratio]);
      }else{
        // Migrate the old shared layout into landscape only; portrait and square start independently.
        const legacy=JSON.parse(localStorage.getItem('kefe.apple-layout.v1')||'null');
        if(legacy)normalizeAppleLayout(legacy,layouts['16:9']);
      }
    }catch(_){}
    return layouts;
  })();
  let appleLayout=appleLayouts[previewAspectRatio]||appleLayouts['16:9'];
  const setActiveAppleLayout=()=>{appleLayout=appleLayouts[previewAspectRatio]||appleLayouts['16:9'];window.kefeAppleLayout=appleLayout;};
  const saveAppleLayoutState=()=>{try{localStorage.setItem(appleLayoutKey,JSON.stringify(appleLayouts));}catch(_){}};
  setActiveAppleLayout();
  function drawTitleCardCanvas(ctx,w,h,t,phaseOverride=null){
    const ph=phaseOverride||titlePhase(t);
    if(ph.mode==='off')return;
    const p=ph.p;
    const title=songTitle.value.trim(),artist=songArtist.value.trim(),album=songAlbum.value.trim(),year=songYear.value.trim();
    const meta=album,yearText=year;
    const img=titleArtImage,hasArt=!!(img&&img.complete&&img.naturalWidth>0);
    const unit=Math.min(w,h),lerp=(a,b)=>a+(b-a)*p;
    const font=(wt,size)=>wt+' '+size+'px "Inter Tight",system-ui,sans-serif';
    // centred (hold) layout
    const bigArt=unit*.34,bigGap=unit*.04,bt=Math.max(20,unit*.06),ba=Math.max(14,unit*.038),bm=Math.max(12,unit*.03);
    const wrapText=(text,f,mw)=>{ctx.font=f;const words=String(text||'').split(/\s+/).filter(Boolean),lines=[];let line='';for(const word of words){const candidate=line?line+' '+word:word;if(line&&ctx.measureText(candidate).width>mw){lines.push(line);line='';}if(ctx.measureText(word).width<=mw){line=line?(line+' '+word):word;continue;}for(const glyph of Array.from(word)){const next=line+glyph;if(line&&ctx.measureText(next).width>mw){lines.push(line);line=glyph;}else line=next;}}if(line)lines.push(line);return lines;};
    // Header layout – same column as the Apple lyrics.
    const aspect=w/Math.max(1,h),landscape=aspect>=1.25,comp=landscape?w*.34:(aspect<.75?w*.84:w*.78);
    const left=landscape?w*.20-comp/2:w*(aspect<.75?.07:aspect<1.25?.08:.082);
    const ht=Math.max(13,unit*.036),hartist=Math.max(11,unit*.028),hm=Math.max(10,unit*.022);
    const hArt=landscape?Math.min(unit*.38,w*.24):unit*.155,hTop=landscape?h*.13:(aspect<.75?unit*.18:Math.max(32,h*.12)),hGap=unit*(landscape?.035:.028);
    const maxW=landscape?comp*.94:w*.82,titleStartLines=wrapText(title,font(750,bt),maxW).length;
    const bigTextH=titleStartLines*bt*1.15+(artist?ba*1.35:0)+(meta?bm*1.4:0)+(yearText?bm*1.4:0),bigTop=(h-(bigArt+bigGap+bigTextH))/2;
    const art=lerp(bigArt,hArt),ax=lerp((w-bigArt)/2,landscape?left+(comp-hArt)/2:left),ay=lerp(bigTop,hTop),r=art*.08;
    ctx.save();
    const cardLayout=appleLayout.card;
    // Saved placement belongs to the pinned lyric-header state only.
    // Keep the opening hold and closing return centred and at native scale.
    const cardOffsetX=cardLayout.x*w*p,cardOffsetY=cardLayout.y*h*p;
    const cardScale=1+(cardLayout.scale-1)*p;
    ctx.translate(cardOffsetX,cardOffsetY);
    ctx.translate(ax,ay);ctx.scale(cardScale,cardScale);ctx.translate(-ax,-ay);
    // Keep the opening title card geometrically centred at every aspect ratio.
    ctx.textBaseline='top';
    // artwork
    const rr=()=>{ctx.beginPath();ctx.moveTo(ax+r,ay);ctx.arcTo(ax+art,ay,ax+art,ay+art,r);ctx.arcTo(ax+art,ay+art,ax,ay+art,r);ctx.arcTo(ax,ay+art,ax,ay,r);ctx.arcTo(ax,ay,ax+art,ay,r);ctx.closePath();};
    ctx.save();ctx.shadowColor='rgba(0,0,0,'+lerp(.5,.35)+')';ctx.shadowBlur=unit*.04;ctx.shadowOffsetY=unit*.012;rr();ctx.fillStyle='#222';ctx.fill();ctx.restore();
    if(hasArt){ctx.save();rr();ctx.clip();try{ctx.drawImage(img,ax,ay,art,art);}catch(err){console.warn('[KEFE title art]',err);}ctx.restore();}
    ctx.shadowColor='rgba(0,0,0,.6)';ctx.shadowBlur=unit*.02;
    // One title card morphs continuously from the centred opening layout into the pinned lyrics header.
    const tx=ax+art+hGap,mw=landscape?comp*.94:Math.max(40,left+comp*(1-2*31/390)-tx);
    const titleEndLines=wrapText(title,font(750,ht),mw).length;
    const startY=ay+art+bigGap,blockH=titleEndLines*ht*1.15+(artist?hartist*1.35:0)+(meta?hm*1.4:0)+(yearText?hm*1.4:0),endY=landscape?startY:ay+(art-blockH)/2;
    let y=lerp(startY,endY);
    const drawCardLine=(text,weight,startSize,endSize,startStep,endStep,color)=>{
      if(!text)return;
      const size=lerp(startSize,endSize),limit=landscape?mw:lerp(maxW,mw),f=font(weight,size),lines=wrapText(text,f,limit);
      ctx.font=f;ctx.fillStyle=color;
      for(const value of lines){const textWidth=ctx.measureText(value).width;const x=landscape?lerp((w-textWidth)/2,left+(comp-textWidth)/2):lerp((w-textWidth)/2,tx);ctx.fillText(value,x,y);y+=lerp(startStep,endStep);}
    };
    ctx.save();
    drawCardLine(title,750,bt,ht,bt*1.25,ht*1.25,'#fff');
    drawCardLine(artist,600,ba,hartist,ba*1.35,hartist*1.35,'rgba(255,255,255,.85)');
    drawCardLine(meta,500,bm,hm,bm*1.4,hm*1.4,'rgba(255,255,255,.6)');
    drawCardLine(yearText,500,bm,hm,bm*1.4,hm*1.4,'rgba(255,255,255,.6)');
    ctx.restore();
    ctx.restore();
  }
  let lyricsEnabled=true;
  /* Safe-area inset (%) shared with the floating toolbar slider; clamps to the same 2-20 range. */
  let safeInsetPct=5;
  try{const sp=JSON.parse(localStorage.getItem('kefe.toolbar.preferences.v1')||'null');if(sp&&Number.isFinite(sp.safeInset))safeInsetPct=Math.max(2,Math.min(20,sp.safeInset));}catch(_){}
  function currentSafeInset(){return safeInsetPct;}
  window.addEventListener('kefe-toolbar-change',e=>{
    if(e.detail?.action==='safe-inset'&&Number.isFinite(Number(e.detail.value))){safeInsetPct=Math.max(2,Math.min(20,Number(e.detail.value)));draw();}
  });
  let lyricLayer=null;
  function draw(){
    if(!canvas||!ctx)return;
    const W=canvas.width,H=canvas.height;
    if(W<2||H<2)return;
    ctx.clearRect(0,0,W,H);
    // Keep all rendered lyrics and title-card text inside the safe margin (toolbar "Safe-area inset", default 5%).
    const safeInset=currentSafeInset()/100;
    const safeX=Math.round(W*safeInset),safeY=Math.round(H*safeInset);
    ctx.save();
    ctx.beginPath();
    ctx.rect(safeX,safeY,Math.max(0,W-safeX*2),Math.max(0,H-safeY*2));
    ctx.clip();
    // The WebGL visualiser is the background; this canvas only composites lyrics/title card.
    const ph=titlePhase(state.time);
    if(lyricsEnabled&&state.effect!=='none'&&state.lines.length&&(state.effect!=='apple'||ph.mode==='header'||ph.mode==='move'||ph.mode==='off')){
      const fn=window.kefeEffects[state.effect];
      if(typeof fn==='function'){
        try{
          const effT=state.time+(state.effect==='apple'?0:0.06);
          const studio=window.kefeLyricStudio,styler=window.kefeStyle;
          // Display mode / case come from the lyric studio; colours, size, outline, glow and placement from the style layer.
          const shown=studio?studio.shape(state.lines,state.effect):state.lines;
          const style=styler?styler.style(currentStyle()):currentStyle();
          const paintEffect=g=>{
            fn(g,W,H,style,shown,effT,titleArtImage);
          };
          // Apple lyrics scroll beneath the pinned title-card header; other effects use the full canvas.
          if(!lyricLayer)lyricLayer=document.createElement('canvas');
          if(lyricLayer.width!==W||lyricLayer.height!==H){lyricLayer.width=W;lyricLayer.height=H;}
          const lc=lyricLayer.getContext('2d');
          if(lc){
            lc.setTransform(1,0,0,1,0,0);lc.clearRect(0,0,W,H);
            if(styler)styler.post(lc,W,H,paintEffect,state.effect);else paintEffect(lc);
            if(state.effect==='apple'){
              // Soft-fade lyrics out at the top/bottom safe edges so a line dissolves instead of being sliced flat.
              // The effect already fades lines under the pinned title header itself, so nothing else masks the layer.
              const fade=Math.min(W,H)*.06;
              lc.save();lc.globalCompositeOperation='destination-in';
              const g=lc.createLinearGradient(0,safeY,0,H-safeY);
              const f=Math.min(.45,fade/Math.max(1,H-safeY*2));
              g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(f,'rgba(0,0,0,1)');g.addColorStop(1-f,'rgba(0,0,0,1)');g.addColorStop(1,'rgba(0,0,0,0)');
              lc.fillStyle=g;lc.fillRect(0,0,W,H);lc.restore();
            }
            ctx.drawImage(lyricLayer,0,0);
          }
          window.kefeResilience?.clearPanelError('effects','effect-render-err');
        }catch(err){
          console.error('[KEFE effect]',state.effect,err);
          window.kefeResilience?.panelError('effects',{
            id:'effect-render-err',
            title:'Lyric effect encountered a rendering error',
            message:'The "'+(state.effect||'selected')+'" effect could not paint this frame cleanly.',
            retryLabel:'Redraw',
            onRetry:()=>{window.kefeResilience?.clearPanelError('effects','effect-render-err');draw();}
          });
        }
      }else{
        console.error('[KEFE effect] No renderer registered for selected effect:',state.effect);
        window.kefeResilience?.panelError('effects',{
          id:'effect-render-err',
          title:'Effect unavailable',
          message:'No renderer is registered for "'+(state.effect||'selected')+'". Select another effect.'
        });
      }
    }else{
      window.kefeResilience?.clearPanelError('effects','effect-render-err');
    }
    if(state.effect==='apple')drawTitleCardCanvas(ctx,W,H,state.time);
    else drawEffectTitleCardCanvas(ctx,W,H,state.time);
    drawTitleCardTimer(ctx,W,H,state.time);
    drawEffectStartTimer(ctx,W,H,state.time);
    ctx.restore();
  }
  function appleTime(value){
    const text=String(value||'').trim();
    if(!text)return NaN;
    if(/^\d+(?:\.\d+)?s$/.test(text))return Number.parseFloat(text);
    const parts=text.split(':').map(Number);
    if(parts.some(Number.isNaN))return NaN;
    if(parts.length===3)return parts[0]*3600+parts[1]*60+parts[2];
    if(parts.length===2)return parts[0]*60+parts[1];
    return parts[0];
  }
  function parseAppleTTML(ttml){
    if(typeof ttml!=='string'||!ttml.trim())return [];
    const source=ttml.replace(/^\uFEFF/,'').trim();
    try{
      const doc=new DOMParser().parseFromString(source,'application/xml');
      if(doc.querySelector('parsererror'))return [];
      const pNodes=Array.from(doc.getElementsByTagNameNS('*','p')).length
        ? Array.from(doc.getElementsByTagNameNS('*','p'))
        : Array.from(doc.getElementsByTagName('p'));
      return pNodes.map(node=>{
        const time=appleTime(node.getAttribute('begin'));
        if(!Number.isFinite(time))return null;
        const words=Array.from(node.children).filter(child=>{
          return String(child.localName||child.tagName||'').toLowerCase()==='span';
        }).map(wordNode=>{
          const wordTime=appleTime(wordNode.getAttribute('begin'));
          const wordEnd=appleTime(wordNode.getAttribute('end'));
          const wordText=String(wordNode.textContent||'').trim();
          return Number.isFinite(wordTime)&&Number.isFinite(wordEnd)&&wordText
            ?{text:wordText,time:wordTime,endTime:wordEnd}
            :null;
        }).filter(Boolean);
        const text=words.length
          ?words.map(word=>word.text).join(' ')
          :String(node.textContent||'').replace(/\s+/g,' ').trim();
        return text?{time,end:Number.isFinite(appleTime(node.getAttribute('end')))?appleTime(node.getAttribute('end')):time+3,text,words}:null;
      }).filter(Boolean).sort((a,b)=>a.time-b.time);
    }catch(error){
      console.warn('[KEFE Apple TTML]',error);
      return [];
    }
  }
  function fmtLrc(time){
    const ms=Math.round(Math.max(0,Number(time)||0)*1000);
    const mins=Math.floor(ms/60000),secs=(ms%60000)/1000;
    return '['+String(mins).padStart(2,'0')+':'+secs.toFixed(3).padStart(6,'0')+']';
  }
  function parseLrcText(text){
    const src=String(text||'').replace(/^﻿/,'').replace(/\r/g,'');
    const offsetMatch=src.match(/^\[offset:\s*(-?\d+)\s*\]/mi);
    const offset=offsetMatch?Number(offsetMatch[1])/1000:0;
    const out=[];
    src.split('\n').forEach(raw=>{
      let line=raw.trim(),m;
      const stamps=[];
      while((m=line.match(/^\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/))){
        const frac=m[3]?Number(m[3])/Math.pow(10,m[3].length):0;
        stamps.push(Number(m[1])*60+Number(m[2])+frac);
        line=line.slice(m[0].length).trim();
      }
      if(!stamps.length)return;
      const clean=line.replace(/<\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?>/g,'').replace(/\s+/g,' ').trim();
      if(!clean)return;
      stamps.forEach(t=>out.push({text:clean,time:Math.max(0,t-offset)}));
    });
    return out.sort((a,b)=>a.time-b.time);
  }
  function parseAppleLrc(lyrics){
    if(typeof lyrics!=='string'||!lyrics.trim())return [];
    return window.kefeLyricModel?.parseLrc(lyrics)||parseLrcText(lyrics);
  }
  const effectDefaultsKey='kefe.effect-defaults.v1';
  const effectFontsKey='kefe.effect-fonts.v1';
  function readEffectDefaults(){try{const saved=JSON.parse(localStorage.getItem(effectDefaultsKey)||'{}');return saved&&typeof saved==='object'?saved:{};}catch(_){return {};}}
  function readEffectFonts(){try{const saved=JSON.parse(localStorage.getItem(effectFontsKey)||'{}');return saved&&typeof saved==='object'?saved:{};}catch(_){return {};}}
  function saveEffectFont(id,value){const fonts=readEffectFonts();if(value)fonts[id]=value;else delete fonts[id];try{localStorage.setItem(effectFontsKey,JSON.stringify(fonts));}catch(_){}}
  function applyEffectDefault(id){
    const saved=readEffectDefaults()[id];if(!saved)return false;
    if(saved.style&&window.kefeStyle?.applyState)window.kefeStyle.applyState(saved.style);
    if(saved.lyricStudio&&window.kefeLyricStudio?.applySettings)window.kefeLyricStudio.applySettings(saved.lyricStudio);
    if(saved.appleLayout&&id==='apple'){
      const savedLayout=saved.appleLayout[previewAspectRatio]||((saved.appleLayout.lyrics||saved.appleLayout.card)&&previewAspectRatio==='16:9'?saved.appleLayout:null);
      if(savedLayout)normalizeAppleLayout(savedLayout,appleLayout);
      saveAppleLayoutState();
      window.kefeAppleLayout=appleLayout;
    }
    return true;
  }
  function saveCurrentEffectDefault(){
    const defaults=readEffectDefaults();
    defaults[state.effect]={
      style:window.kefeStyle?.state?.()||null,
      lyricStudio:window.kefeLyricStudio?.settings?.()||null,
      appleLayout:state.effect==='apple'?{...(readEffectDefaults()[state.effect]?.appleLayout||{}),[previewAspectRatio]:JSON.parse(JSON.stringify(appleLayout))}:null
    };
    try{localStorage.setItem(effectDefaultsKey,JSON.stringify(defaults));return true;}catch(_){return false;}
  }
  function clearCurrentEffectDefault(){
    const defaults=readEffectDefaults();delete defaults[state.effect];
    try{localStorage.setItem(effectDefaultsKey,JSON.stringify(defaults));return true;}catch(_){return false;}
  }
  function setEffect(id){
    state.effect=id;
    window.kefeStyle?.activate?.(id);
    applyEffectDefault(id);
    const savedDefaults=readEffectDefaults()[id];
    const lyricStudio=window.kefeLyricStudio;
    if(lyricStudio?.applySettings){
      if(savedDefaults?.lyricStudio){
        const settings=lyricStudio.settings();
        if(settings.mode!=='line')lyricStudio.applySettings({...settings,mode:'line'});
      }else{
        lyricStudio.applySettings({mode:'line',chunk:3,caseMode:'asis',alignment:'justify'});
      }
    }
    fontSelect.value=readEffectFonts()[id]||'';
    fontSelect.dispatchEvent(new Event('change',{bubbles:true}));
    document.querySelectorAll('#lyricEffectOptions .kefe-lyric-effect-option').forEach(b=>{const active=b.dataset.effect===id;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});
    const c=window.KEFE_TYPE?.effects?.[id]||{};
    document.getElementById('fontName').textContent=c.family||'System UI';
    document.getElementById('fontMeta').textContent=fontSelect.value ? 'Selected font · '+fontSelect.value : 'Effect font · '+(c.family||'System UI');
    draw();
    syncLyricEffectPreviewNav();
    window.dispatchEvent(new CustomEvent('kefe-effect-change',{detail:{effect:id}}));
    return true;
  }
  function syncLyricEffectPreviewNav(){
    const options=Array.from(document.querySelectorAll('#lyricEffectOptions .kefe-lyric-effect-option'));
    const index=options.findIndex(option=>option.dataset.effect===state.effect);
    if(lyricEffectPreviewStatus)lyricEffectPreviewStatus.textContent=index>=0?(index+1)+' / '+options.length:'';
    if(lyricEffectPreviewPrevious)lyricEffectPreviewPrevious.disabled=options.length<2;
    if(lyricEffectPreviewNext)lyricEffectPreviewNext.disabled=options.length<2;
  }
  let lyricEffectPreviewPrevious=null,lyricEffectPreviewNext=null,lyricEffectPreviewStatus=null;
  const lyricEffectOptions=document.getElementById('lyricEffectOptions');
  /* Every lyric-effect card paints a real frame of that effect. The default
     sample is the same pangram as the lyrics placeholder, so the effect section
     and the lyrics input always agree. */
  const EFFECT_PREVIEW_PHRASE='The quick brown fox jumps over the lazy dog.';
  const effectPreviewCards=[];
  let effectPreviewQueue=[];
  let effectPreviewScheduled=false;
  function effectPreviewLine(phrase){
    const text=String(phrase).replace(/\s+/g,' ').trim();
    /* Spread the words across the 1.0-2.6s window the preview loops through, so
       every word reaches its active state instead of only the first few. */
    const tokens=text.split(' ').filter(Boolean);
    const step=1.6/Math.max(1,tokens.length);
    const words=tokens.map((word,i)=>({text:word,time:1+i*step,endTime:1+(i+1)*step}));
    return {text,time:1,endTime:2.9,words};
  }
  function paintEffectPreview(entry,time=1.6){
    const {canvas,id,sample}=entry;
    const ctx=canvas.getContext('2d');
    if(!ctx)return false;
    const W=canvas.width,H=canvas.height,fn=window.kefeEffects?.[id];
    ctx.setTransform(1,0,0,1,0,0);
    ctx.clearRect(0,0,W,H);
    if(typeof fn!=='function')return false;
    const contract=window.KEFE_TYPE?.effects?.[id]||{};
    const base={
      effect:id,
      fontSize:Math.min(W,H)*.21,
      textColor:'#fff',
      accentColor:'#ef3f38',
      flipcardsColor:'#fff',
      flipcardsAccent:'rgba(255,255,255,.25)',
      kefeMotionFont:contract.family||'Open Sans'
    };
    const styler=window.kefeStyle;
    const style=styler?.style?styler.style(base):base;
    const lines=[effectPreviewLine(EFFECT_PREVIEW_PHRASE)];
    try{
      if(styler?.post)styler.post(ctx,W,H,target=>fn(target,W,H,style,lines,time,null),id);
      else fn(ctx,W,H,style,lines,time,null);
      return true;
    }catch(error){
      sample.dataset.previewError='true';
      console.warn('[KEFE effect preview]',id,error);
      try{
        ctx.setTransform(1,0,0,1,0,0);
        ctx.clearRect(0,0,W,H);
        ctx.fillStyle='#ffffff';
        ctx.font='700 '+Math.round(Math.min(W,H)*0.18)+'px system-ui,sans-serif';
        ctx.textAlign='center';
        ctx.textBaseline='middle';
        ctx.fillText(EFFECT_PREVIEW_PHRASE,W/2,H/2);
        return true;
      }catch(_){return false;}
    }
  }
  let activeEffectPreview=null;
  function stopEffectPreview(entry){
    if(!entry)return;
    entry.animating=false;
    if(entry.animationFrame)cancelAnimationFrame(entry.animationFrame);
    entry.animationFrame=0;
    entry.animationStart=0;
    if(activeEffectPreview===entry)activeEffectPreview=null;
    paintEffectPreview(entry,1.6);
  }
  function startEffectPreview(entry){
    if(!entry||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    if(activeEffectPreview&&activeEffectPreview!==entry)stopEffectPreview(activeEffectPreview);
    if(activeEffectPreview===entry)return;
    activeEffectPreview=entry;
    entry.animating=true;
    const tick=now=>{
      if(activeEffectPreview!==entry||!entry.animating)return;
      if(!entry.animationStart)entry.animationStart=now;
      const time=1+(((now-entry.animationStart)/1000)%1.6);
      paintEffectPreview(entry,time);
      entry.animationFrame=requestAnimationFrame(tick);
    };
    entry.animationFrame=requestAnimationFrame(tick);
  }
  function queueEffectPreview(entry){
    effectPreviewQueue.push(entry);
    if(effectPreviewScheduled)return;
    effectPreviewScheduled=true;
    const paintBatch=()=>{
      for(let i=0;i<3&&effectPreviewQueue.length;i++)paintEffectPreview(effectPreviewQueue.shift());
      if(effectPreviewQueue.length)requestAnimationFrame(paintBatch);
      else effectPreviewScheduled=false;
    };
    requestAnimationFrame(paintBatch);
  }
  function repaintEffectPreviews(){
    effectPreviewQueue=[];
    effectPreviewCards.forEach(entry=>{
      if(!paintEffectPreview(entry)){
        entry.sample.textContent=EFFECT_PREVIEW_PHRASE;
        entry.canvas.remove();
      }
    });
  }
  if(document.fonts?.ready)document.fonts.ready.then(repaintEffectPreviews).catch(()=>{});
  window.addEventListener('kefe-effects-ready',repaintEffectPreviews);
  /* style-layer.js is deferred and wraps every renderer after this script runs.
     Repaint once the page and the wrapped renderers are both settled. */
  window.addEventListener('load',repaintEffectPreviews,{once:true});
  setTimeout(repaintEffectPreviews,400);
  function addLyricEffectOption(id,label){
    const button=document.createElement('button');
    button.type='button';
    button.className='kefe-lyric-effect-option';
    button.dataset.effect=id;
    button.dataset.samplePhrase=EFFECT_PREVIEW_PHRASE;
    button.setAttribute('aria-label','Preview '+label+' lyric effect: '+EFFECT_PREVIEW_PHRASE);
    button.setAttribute('aria-pressed','false');
    const sample=document.createElement('span');
    sample.className='kefe-lyric-effect-sample';
    sample.setAttribute('aria-hidden','true');
    const canvas=document.createElement('canvas');
    canvas.className='kefe-lyric-effect-canvas';
    canvas.width=360;
    canvas.height=180;
    canvas.setAttribute('aria-hidden','true');
    sample.appendChild(canvas);
    const entry={canvas,id,sample,button,animating:false,animationFrame:0,animationStart:0};
    effectPreviewCards.push(entry);
    queueEffectPreview(entry);
    button.addEventListener('pointerenter',event=>{if(event.pointerType!=='touch')startEffectPreview(entry);});
    button.addEventListener('pointerleave',()=>stopEffectPreview(entry));
    button.addEventListener('focus',()=>startEffectPreview(entry));
    button.addEventListener('blur',()=>stopEffectPreview(entry));
    const name=document.createElement('span');
    name.className='kefe-lyric-effect-name';
    name.textContent=label;
    button.append(sample,name);
    button.addEventListener('click',()=>setEffect(id));
    lyricEffectOptions.appendChild(button);
  }
  const lyricsEnabledToggle=document.getElementById('lyricsEnabledToggle');
  function syncLyricsEnabledToggle(){if(!lyricsEnabledToggle)return;lyricsEnabledToggle.classList.toggle('is-on',lyricsEnabled);lyricsEnabledToggle.setAttribute('aria-checked',String(lyricsEnabled));const state=lyricsEnabledToggle.querySelector('.kefe-switch-state');if(state)state.textContent=lyricsEnabled?'On':'Off';lyricsEnabledToggle.title=lyricsEnabled?'Turn lyrics off':'Turn lyrics on';}
  lyricsEnabledToggle?.addEventListener('click',()=>{lyricsEnabled=!lyricsEnabled;syncLyricsEnabledToggle();draw();});
  syncLyricsEnabledToggle();


  effectDefinitions.filter(([id])=>id!=='karaoke'&&id!=='bounce').forEach(([id,label])=>addLyricEffectOption(id,label));

  /* Compact beUI-style horizontal lyric-effect carousel. Keep the existing effect
     buttons and selection logic; only change how the gallery is presented/navigation works. */
  (() => {
    if (!lyricEffectOptions || lyricEffectOptions.dataset.carouselReady === 'true') return;
    lyricEffectOptions.dataset.carouselReady = 'true';
    const host = document.createElement('div');
    host.className = 'kefe-lyric-effect-carousel';
    const previous = document.createElement('button');
    previous.type = 'button';
    previous.className = 'kefe-lyric-effect-carousel-nav';
    previous.setAttribute('aria-label', 'Scroll to previous lyric effects');
    previous.textContent = '‹';
    const next = document.createElement('button');
    next.type = 'button';
    next.className = 'kefe-lyric-effect-carousel-nav';
    next.setAttribute('aria-label', 'Scroll to more lyric effects');
    next.textContent = '›';
    lyricEffectOptions.parentNode.insertBefore(host, lyricEffectOptions);
    host.append(previous, lyricEffectOptions, next);
    const scroll = direction => lyricEffectOptions.scrollBy({ left: direction * Math.max(180, lyricEffectOptions.clientWidth * .72), behavior: 'smooth' });
    previous.addEventListener('click', () => scroll(-1));
    next.addEventListener('click', () => scroll(1));
    const sync = () => {
      previous.disabled = lyricEffectOptions.scrollLeft <= 2;
      next.disabled = lyricEffectOptions.scrollLeft + lyricEffectOptions.clientWidth >= lyricEffectOptions.scrollWidth - 2;
    };
    lyricEffectOptions.addEventListener('scroll', sync, { passive: true });
    window.addEventListener('resize', sync);
    lyricEffectOptions.addEventListener('keydown', event => {
      if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        const direction = event.key === 'ArrowRight' ? 1 : -1;
        const buttons = [...lyricEffectOptions.querySelectorAll('.kefe-lyric-effect-option')];
        const current = buttons.indexOf(document.activeElement);
        if (current >= 0) {
          event.preventDefault();
          buttons[Math.max(0, Math.min(buttons.length - 1, current + direction))]?.focus();
          buttons[Math.max(0, Math.min(buttons.length - 1, current + direction))]?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
        } else scroll(direction);
      }
    });
    requestAnimationFrame(sync);
  })();

  /* Preview-stage navigation changes the active renderer without moving focus
     away from the canvas or requiring the user to return to the effect gallery. */
  (() => {
    const stage=document.querySelector('.kefe-stage');
    if(!stage||stage.querySelector('.kefe-lyric-effect-preview-nav'))return;
    const nav=document.createElement('div');
    nav.className='kefe-lyric-effect-preview-nav';
    nav.setAttribute('role','group');
    nav.setAttribute('aria-label','Browse lyric effects');
    lyricEffectPreviewPrevious=document.createElement('button');
    lyricEffectPreviewPrevious.type='button';
    lyricEffectPreviewPrevious.className='kefe-lyric-effect-preview-button';
    lyricEffectPreviewPrevious.setAttribute('aria-label','Previous lyric effect');
    lyricEffectPreviewPrevious.title='Previous lyric effect';
    lyricEffectPreviewPrevious.textContent='‹';
    lyricEffectPreviewStatus=document.createElement('span');
    lyricEffectPreviewStatus.className='kefe-lyric-effect-preview-count';
    lyricEffectPreviewStatus.setAttribute('aria-live','polite');
    lyricEffectPreviewNext=document.createElement('button');
    lyricEffectPreviewNext.type='button';
    lyricEffectPreviewNext.className='kefe-lyric-effect-preview-button';
    lyricEffectPreviewNext.setAttribute('aria-label','Next lyric effect');
    lyricEffectPreviewNext.title='Next lyric effect';
    lyricEffectPreviewNext.textContent='›';
    const changeEffect=direction=>{
      const options=Array.from(lyricEffectOptions?.querySelectorAll('.kefe-lyric-effect-option')||[]);
      if(options.length<2)return;
      const current=options.findIndex(option=>option.dataset.effect===state.effect);
      const next=(Math.max(0,current)+direction+options.length)%options.length;
      setEffect(options[next].dataset.effect);
      const target=options[next],grid=lyricEffectOptions;
      grid.scrollTo({top:Math.max(0,target.offsetTop-grid.offsetTop-4),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
    };
    lyricEffectPreviewPrevious.addEventListener('click',()=>changeEffect(-1));
    lyricEffectPreviewNext.addEventListener('click',()=>changeEffect(1));
    nav.append(lyricEffectPreviewPrevious,lyricEffectPreviewStatus,lyricEffectPreviewNext);
    const appearanceControls=document.querySelector('.kefe-panel[data-panel-view="effects"] .kefe-lyrics-power');
    if(appearanceControls)appearanceControls.appendChild(nav);
    else stage.appendChild(nav);
    syncLyricEffectPreviewNav();
  })();

  function openEditorPanel(panel){
    const editingRoot=document.querySelector('.kefe-editing');
    editingRoot?.setAttribute('data-active-panel',panel);
    editingRoot?.setAttribute('data-selected-section',panel);
    document.querySelectorAll('.kefe-section').forEach(b=>b.classList.toggle('active',b.dataset.panel===panel));
    document.querySelectorAll('.kefe-panel').forEach(p=>p.classList.toggle('active',p.dataset.panelView===panel));
    document.querySelectorAll('[data-shell-panel]').forEach(button=>{
      const active=button.dataset.shellPanel===panel;
      button.classList.toggle('is-current',active);
      if(active)button.setAttribute('aria-current','page');
      else button.removeAttribute('aria-current');
      if(active&&window.matchMedia('(max-width: 640px)').matches){
        requestAnimationFrame(()=>button.scrollIntoView({behavior:'smooth',block:'nearest',inline:'center'}));
      }
    });
    document.querySelectorAll('[data-dock-panel]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.dockPanel===panel)));
  }
  document.querySelectorAll('.kefe-section').forEach(button=>button.addEventListener('click',()=>openEditorPanel(button.dataset.panel)));
  openEditorPanel(document.querySelector('.kefe-section.active')?.dataset.panel || 'media');
  const previewPane=document.querySelector('.kefe-preview');
  function fitPreviewStage(){
    if(!previewPane||!previewStage)return;
    const active=previewAspectRatio||'16:9';
    const ratio=active==='9:16'?9/16:active==='1:1'?1:16/9;
    if(previewStage.classList.contains('kefe-pseudo-fullscreen')||document.fullscreenElement===previewStage){
      // Fullscreen: largest box of the chosen aspect that fits the screen, centred on black.
      const vw=document.fullscreenElement===previewStage?(window.screen&&screen.width&&Math.abs(innerWidth-screen.width)<4?screen.width:innerWidth):innerWidth,vh=innerHeight;
      let fw=vw,fh=fw/ratio;if(fh>vh){fh=vh;fw=fh*ratio;}
      // The UA forces the fullscreen element to 100%×100%, so the canvases are letterboxed via CSS vars instead.
      previewStage.style.width='';previewStage.style.height='';
      previewStage.style.setProperty('--fs-w',Math.floor(fw)+'px');previewStage.style.setProperty('--fs-h',Math.floor(fh)+'px');
      window.dispatchEvent(new Event('kefe-stage-resize'));
      return;
    }
    // Windowed: fit the largest box of the chosen aspect inside the pane's free area.
    // The pane is sized by the layout grid (see "Stable preview stage" in styles.css), never by the stage,
    // so this measurement cannot feed back into itself.
    const cs=getComputedStyle(previewPane);
    const padX=(parseFloat(cs.paddingLeft)||0)+(parseFloat(cs.paddingRight)||0);
    const padY=(parseFloat(cs.paddingTop)||0)+(parseFloat(cs.paddingBottom)||0);
    const paneWidth=Math.max(0,previewPane.clientWidth-padX);
    const paneHeight=Math.max(0,previewPane.clientHeight-padY);
    // A hidden or not-yet-laid-out pane has no reliable dimensions. Keep the last
    // valid stage size until its ResizeObserver reports the real available space.
    if(paneWidth<=0||paneHeight<=0)return;
    let width=Math.min(paneWidth,1280);
    let height=width/ratio;
    if(height>paneHeight){height=paneHeight;width=height*ratio;}
    width=Math.max(1,Math.floor(width));
    height=Math.max(1,Math.floor(height));
    previewStage.style.flexShrink='0';
    previewStage.style.minHeight='0';
    if(previewStage.style.width!==width+'px')previewStage.style.width=width+'px';
    if(previewStage.style.height!==height+'px')previewStage.style.height=height+'px';
  }
  let fitQueued=false;
  const queueFit=()=>{if(fitQueued)return;fitQueued=true;requestAnimationFrame(()=>{fitQueued=false;fitPreviewStage();});};
  if(typeof ResizeObserver!=='undefined'&&previewPane){
    const fitObserver=new ResizeObserver(queueFit);
    fitObserver.observe(previewPane);
  }
  window.addEventListener('resize',queueFit,{passive:true});
  window.visualViewport?.addEventListener('resize',queueFit);
  window.addEventListener('kefe-preview-fit',queueFit);
  const aspectSelect=document.getElementById('kefeAspect');
  aspectSelect?.addEventListener('change',()=>{
    previewAspectRatio=aspectSelect.value;
    setActiveAppleLayout();
    // Preview canvas follows the chosen aspect so effects lay out for it instead of being stretched.
    if(!exporting){
      const pd=previewAspectRatio==='9:16'?[1080,1920]:previewAspectRatio==='1:1'?[1080,1080]:[1920,1080];
      canvas.width=pd[0];canvas.height=pd[1];
    }
    previewStage?.classList.remove('is-16x9','is-9x16','is-1x1');
    previewStage?.classList.add('is-'+previewAspectRatio.replace(':','x'));
    fitPreviewStage();
    window.dispatchEvent(new Event('resize'));
  });

  fitPreviewStage();
  const previewFullscreen=document.getElementById('previewFullscreen');
  if(previewFullscreen&&previewStage&&previewFullscreen.parentElement!==previewStage)previewStage.appendChild(previewFullscreen);
  function syncPreviewFullscreen(){
    if(!previewFullscreen||!previewStage)return;
    const active=document.fullscreenElement===previewStage||previewStage.classList.contains('kefe-pseudo-fullscreen');
    previewFullscreen.setAttribute('aria-label',active?'Exit fullscreen':'Enter fullscreen');
    previewFullscreen.title=active?'Exit fullscreen':'Enter fullscreen';
    const layoutControls=document.getElementById('kefeFloatingToolbar');
    if(layoutControls)layoutControls.style.display='flex';
    previewFullscreen.innerHTML=window.kefeIcon?window.kefeIcon(active?'minimize':'maximize'):'<span data-kefe-icon="'+(active?'minimize':'maximize')+'" aria-hidden="true"></span>';
  }
  const fullscreenTimeline=document.querySelector('.kefe-timeline');
  let fullscreenTimelinePlaceholder=null;
  function syncFullscreenTimeline(active){
    if(!fullscreenTimeline||!previewStage)return;
    if(active){
      if(fullscreenTimeline.parentElement===previewStage)return;
      const parent=fullscreenTimeline.parentNode;
      if(!parent)return;
      fullscreenTimelinePlaceholder=document.createComment('kefe-fullscreen-timeline');
      parent.insertBefore(fullscreenTimelinePlaceholder,fullscreenTimeline);
      previewStage.appendChild(fullscreenTimeline);
      fullscreenTimeline.classList.add('kefe-fullscreen-timeline');
      return;
    }
    if(fullscreenTimeline.parentElement===previewStage){
      if(fullscreenTimelinePlaceholder?.parentNode)fullscreenTimelinePlaceholder.parentNode.insertBefore(fullscreenTimeline,fullscreenTimelinePlaceholder);
      fullscreenTimelinePlaceholder?.remove();
      fullscreenTimelinePlaceholder=null;
    }
    fullscreenTimeline.classList.remove('kefe-fullscreen-timeline');
  }
  async function togglePreviewFullscreen(){
    if(!previewStage)return;
    const pseudo=previewStage.classList.contains('kefe-pseudo-fullscreen');
    const mobile=window.matchMedia('(max-width: 700px), (pointer: coarse)').matches;
    const setPseudo=active=>{
      previewStage.classList.toggle('kefe-pseudo-fullscreen',active);
      syncFullscreenTimeline(active||document.fullscreenElement===previewStage);
      document.documentElement.classList.toggle('kefe-fullscreen-open',active);
      document.body.classList.toggle('kefe-fullscreen-open',active);
      if(active){
        previewStage.style.width='';
        previewStage.style.height='';
      }else{
        previewStage.style.removeProperty('--fs-w');
        previewStage.style.removeProperty('--fs-h');
      }
      fitPreviewStage();
      syncPreviewFullscreen();
      draw();
    };
    if(pseudo){setPseudo(false);return;}
    if(document.fullscreenElement===previewStage){
      try{await document.exitFullscreen();}catch(error){console.warn('[KEFE fullscreen exit]',error);}
      return;
    }
    // iOS Safari does not consistently support fullscreen on arbitrary elements.
    // Use the viewport-fixed preview on touch devices instead of invoking a partial native fullscreen.
    if(mobile||typeof previewStage.requestFullscreen!=='function'){
      if(document.fullscreenElement){try{await document.exitFullscreen();}catch(error){console.warn('[KEFE fullscreen exit]',error);}}
      setPseudo(true);
      return;
    }
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      await previewStage.requestFullscreen();
    }catch(error){
      console.warn('[KEFE fullscreen]',error);
      setPseudo(true);
    }
    fitPreviewStage();syncPreviewFullscreen();draw();
  }
  previewFullscreen?.addEventListener('click',togglePreviewFullscreen);
  document.addEventListener('fullscreenchange',()=>{
    if(document.fullscreenElement!==previewStage){previewStage?.classList.remove('kefe-pseudo-fullscreen');document.documentElement.classList.remove('kefe-fullscreen-open');document.body.classList.remove('kefe-fullscreen-open');}
    syncFullscreenTimeline(document.fullscreenElement===previewStage||previewStage?.classList.contains('kefe-pseudo-fullscreen'));
    syncPreviewFullscreen();fitPreviewStage();draw();
  });
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&previewStage?.classList.contains('kefe-pseudo-fullscreen')){togglePreviewFullscreen();}});
  syncPreviewFullscreen();
  function updatePlayButton(){
    const button=document.getElementById('playButton');
    if(!button)return;
    const playing=!!audio.src&&!audio.paused;
    button.setAttribute('aria-label',playing?'Pause':'Play');
    button.setAttribute('title',playing?'Pause':'Play');
    button.innerHTML=window.kefeIcon?window.kefeIcon(playing?'pause':'play',playing?'kefe-pause-icon':'kefe-play-icon'):'<span data-kefe-icon="'+(playing?'pause':'play')+'" data-icon-class="'+(playing?'kefe-pause-icon':'kefe-play-icon')+'" aria-hidden="true"></span>';
  }
  document.getElementById('playButton').onclick=async()=>{
    if(audio.src){
      if(audio.paused){
        /* The transport has no separate mute control: always restore audible playback
           when the user explicitly presses Play. Keep the volume slider's level intact. */
        audio.muted=false;
        const graph=window.kefeAudioGraph?.ensure?.();
        const audioContext=graph?.ac||window.kefeAudioGraph?.context?.();
        if(audioContext&&audioContext.state!=='running'){
          try{
            await audioContext.resume();
            if(audioContext.state!=='running')throw new Error('Audio output is still suspended');
          }catch(error){
            console.warn('[KEFE audio context]',error);
            const msg='Audio context could not resume: '+(error?.message||'unknown audio output error');
            setLyricsStatus(msg);
            window.kefeAlert?.(msg,{variant:'warning',title:'Audio output suspended'});
          }
        }
        try{
          await audio.play();
          if(audio.paused)throw new Error('The media did not start playing');
        }catch(error){
          console.warn('[KEFE audio playback]',error);
          const msg='Could not play this media file: '+(error?.message||'unknown playback error');
          setLyricsStatus(msg);
          window.kefeAlert?.(msg,{variant:'destructive',title:'Playback failed'});
        }
      }else audio.pause();
    }else{state.time=state.time>=30?0:state.time+.05;updateTime();draw();}
  };
  document.getElementById('restartButton')?.addEventListener('click',()=>{
    if(audio.src)audio.currentTime=0;
    if(video.src)video.currentTime=0;
    state.time=0;
    range.value='0';
    updateTime();
    draw();
    updatePlayButton();
  });
  function decodeText(bytes){
    try{return new TextDecoder('utf-8').decode(bytes).replace(/\0/g,'').trim();}catch(_){return '';}
  }
  function decodeLatin(bytes){
    let out='';for(let i=0;i<bytes.length;i++)if(bytes[i])out+=String.fromCharCode(bytes[i]);return out.trim();
  }
  function readId3Text(bytes){
    if(bytes.length<4)return '';
    const encoding=bytes[0],data=bytes.slice(1);
    if(encoding===1&&data.length>=2){
      try{return new TextDecoder('utf-16').decode(data).replace(/\0/g,'').trim();}catch(_){}
    }
    if(encoding===2){
      try{return new TextDecoder('utf-16be').decode(data).replace(/\0/g,'').trim();}catch(_){}
    }
    return encoding===3?decodeText(data):decodeLatin(data);
  }
  function readMp4String(bytes){
    const clean=value=>String(value||'').replace(/[\0\x01-\x08\x0B\x0C\x0E-\x1F]/g,' ').replace(/^data[^\x20]*\s*/i,'').trim();
    const decoders=[
      ()=>new TextDecoder('utf-8',{fatal:false}).decode(bytes),
      ()=>new TextDecoder('utf-16le',{fatal:false}).decode(bytes),
      ()=>new TextDecoder('utf-16be',{fatal:false}).decode(bytes)
    ];
    for(const decode of decoders){
      try{
        const value=clean(decode());
        if(value&&value.length<500&&!/^[^\p{L}\p{N}]{3,}/u.test(value))return value;
      }catch(_){}
    }
    return '';
  }
  function readMp4AtomValue(bytes,atomName){
    const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    const decoder=new TextDecoder('utf-8',{fatal:false});
    const findAtom=(start,end)=>{
      let offset=start;
      while(offset+8<=end){
        let size=view.getUint32(offset);
        const type=decoder.decode(bytes.slice(offset+4,offset+8));
        let header=8;
        if(size===1){
          if(offset+16>end)return '';
          const high=view.getUint32(offset+8),low=view.getUint32(offset+12);
          size=high*4294967296+low;header=16;
        }else if(size===0){
          size=end-offset;
        }
        if(size<header||offset+size>end)return '';
        const payloadStart=offset+header,payloadEnd=offset+size;
        if(type===atomName){
          const payload=bytes.slice(payloadStart,payloadEnd);
          const dataIndex=decoder.decode(payload).indexOf('data');
          if(dataIndex>=0){
            const marker=Math.min(payload.length-8,Math.max(0,dataIndex-4));
            const text=readMp4String(payload.slice(marker));
            if(text)return text;
          }
          return readMp4String(payload.slice(0,Math.min(payload.length,512)));
        }
        const container=['moov','udta','meta','ilst','----'].includes(type);
        if(container){
          const childStart=type==='meta'?payloadStart+4:payloadStart;
          const value=findAtom(childStart,payloadEnd);
          if(value)return value;
        }
        offset+=size;
      }
      return '';
    };
    return findAtom(0,bytes.byteLength);
  }
  async function readEmbeddedMetadata(file){
    /* MP4/M4A metadata atoms can be stored near the end of the file. Read complete
       small files; cap the buffer for large uploads to avoid duplicating huge media. */
    const metadataReadLimit=32*1024*1024;
    const head=await file.slice(0,Math.min(file.size,metadataReadLimit)).arrayBuffer();
    const bytes=new Uint8Array(head),out={};
    if(bytes[0]===0x49&&bytes[1]===0x44&&bytes[2]===0x33){
      const version=bytes[3]||3;
      let offset=10;
      const size=((bytes[6]&127)<<21)|((bytes[7]&127)<<14)|((bytes[8]&127)<<7)|(bytes[9]&127);
      const limit=Math.min(bytes.length,10+size);
      while(offset+10<=limit){
        const id=decodeLatin(bytes.slice(offset,offset+4));
        if(!/^[A-Z0-9]{4}$/.test(id))break;
        let frameSize=version>=4?((bytes[offset+4]&127)<<21)|((bytes[offset+5]&127)<<14)|((bytes[offset+6]&127)<<7)|(bytes[offset+7]&127):((bytes[offset+4]<<24)|(bytes[offset+5]<<16)|(bytes[offset+6]<<8)|bytes[offset+7]);
        if(!frameSize||offset+10+frameSize>limit)break;
        if(id==='APIC'&&!out.artworkBlob){
          const frame=bytes.slice(offset+10,offset+10+frameSize);
          try{
            let p=1;while(p<frame.length&&frame[p]!==0)p++;
            const mime=decodeLatin(frame.slice(1,p)).toLowerCase()||'image/jpeg';p+=2;
            const encoding=frame[0];
            if(encoding===1||encoding===2){while(p+1<frame.length&&!(frame[p]===0&&frame[p+1]===0))p+=2;p+=2;}
            else{while(p<frame.length&&frame[p]!==0)p++;p++;}
            if(p<frame.length){const imageBytes=frame.slice(p);if(imageBytes.length>8){const type=mime==='image/png'||imageBytes[0]===0x89&&imageBytes[1]===0x50?'image/png':mime==='image/webp'?'image/webp':'image/jpeg';out.artworkBlob=new Blob([imageBytes],{type});}}
          }catch(error){console.warn('[KEFE embedded artwork]',error);}
        }
        const value=readId3Text(bytes.slice(offset+10,offset+10+frameSize));
        if(value){
          if(id==='TIT2')out.title=value;
          if(id==='TPE1')out.artist=value;
          if(id==='TALB')out.album=value;
          if(id==='TYER'||id==='TDRC')out.year=value.slice(0,4);
        }
        offset+=10+frameSize;
      }
    }
    const atom=(source,name)=>{
      const marker=name==='title'?'©nam':name==='artist'?'©ART':name==='album'?'©alb':name==='year'?'©day':'';
      return marker?readMp4AtomValue(source,marker):'';
    };
    let tailBytes=null;
    if(file.size>bytes.length){
      const tail=await file.slice(Math.max(metadataReadLimit,file.size-metadataReadLimit),file.size).arrayBuffer();
      tailBytes=new Uint8Array(tail);
    }
    const tailAtom=name=>{
      if(!tailBytes)return '';
      const type='moov';
      for(let i=4;i+4<=tailBytes.length;i++){
        if(tailBytes[i]!==type.charCodeAt(0)||tailBytes[i+1]!==type.charCodeAt(1)||tailBytes[i+2]!==type.charCodeAt(2)||tailBytes[i+3]!==type.charCodeAt(3))continue;
        const start=i-4;
        let size=(tailBytes[start]*16777216)+(tailBytes[start+1]<<16)+(tailBytes[start+2]<<8)+tailBytes[start+3],header=8;
        if(size===1){
          if(start+16>tailBytes.length)continue;
          const high=(tailBytes[start+8]*16777216)+(tailBytes[start+9]<<16)+(tailBytes[start+10]<<8)+tailBytes[start+11];
          const low=(tailBytes[start+12]*16777216)+(tailBytes[start+13]<<16)+(tailBytes[start+14]<<8)+tailBytes[start+15];
          size=high*4294967296+low;header=16;
        }
        if(size<header||start+size>tailBytes.length)continue;
        const moov=tailBytes.slice(start,start+size);
        const value=atom(moov,name);
        if(value)return value;
      }
      return '';
    };
    const extractMp4Artwork=source=>{
      if(!source)return null;
      const textAt=(index,value)=>index>=0&&index+value.length<=source.length&&value.split('').every((ch,n)=>source[index+n]===ch.charCodeAt(0));
      for(let i=0;i+4<=source.length;i++){
        if(!textAt(i,'covr'))continue;
        const searchEnd=Math.min(source.length,i+1024*1024);
        for(let j=i+4;j+4<=searchEnd;j++){
          if(!textAt(j,'data')||j<4)continue;
          const start=j-4,size=(source[start]*16777216)+(source[start+1]<<16)+(source[start+2]<<8)+source[start+3];
          const imageStart=j+12,imageEnd=start+size;
          if(size<16||imageEnd>source.length||imageStart>=imageEnd)continue;
          const imageBytes=source.slice(imageStart,imageEnd);
          if(imageBytes.length<8)continue;
          const type=imageBytes[0]===0x89&&imageBytes[1]===0x50&&imageBytes[2]===0x4e&&imageBytes[3]===0x47?'image/png':imageBytes[0]===0x52&&imageBytes[1]===0x49&&imageBytes[2]===0x46&&imageBytes[3]===0x46?'image/webp':'image/jpeg';
          return new Blob([imageBytes],{type});
        }
      }
      return null;
    };
    if(!out.artworkBlob)out.artworkBlob=extractMp4Artwork(bytes)||extractMp4Artwork(tailBytes);
    if(!out.title)out.title=atom(bytes,'title')||tailAtom('title');
    if(!out.artist)out.artist=atom(bytes,'artist')||tailAtom('artist');
    if(!out.album)out.album=atom(bytes,'album')||tailAtom('album');
    if(!out.year)out.year=(atom(bytes,'year')||tailAtom('year')).slice(0,4);
    return out;
  }
  function normalizeSearchText(value){
    return String(value||'').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/&/g,' and ').replace(/[^a-z0-9]+/g,' ').trim();
  }
  function filenameMetadata(file){
    const raw=String(file.name||'').replace(/\.[^.]+$/,'').replace(/^[\s\d._)\-]+/,'').replace(/[._]+/g,' ').trim();
    const parts=raw.split(/\s+[-–—]\s+/).map(v=>v.trim()).filter(Boolean);
    const generic=/^(?:audio|video|track|recording|unknown|untitled|download|media|file)(?:\s*\d+)?$/i;
    if(!raw||generic.test(raw))return {};
    if(parts.length>1){
      if(generic.test(parts[0])||generic.test(parts.slice(1).join(' - ')))return {};
      return {artist:parts[0],title:parts.slice(1).join(' - ')};
    }
    return {title:raw};
  }
  function coreTitle(value){
    return normalizeSearchText(String(value||'').replace(/\(.*?\)|\[.*?\]/g,' ').replace(/\s-\s.*$/,''));
  }
  function rankTrack(item,meta,duration){
    const title=normalizeSearchText(meta.title),artist=normalizeSearchText(meta.artist),album=normalizeSearchText(meta.album);
    const itemTitle=normalizeSearchText(item.trackName),itemArtist=normalizeSearchText(item.artistName),itemAlbum=normalizeSearchText(item.collectionName);
    const versionPattern=/\b(remix|rework|bootleg|mashup|nightcore|slowed|sped up|speed up|reverb|karaoke|cover|instrumental|live)\b/;
    const sourceHasVersion=versionPattern.test(title),resultHasVersion=versionPattern.test(itemTitle);
    let score=0;
    const itemCore=coreTitle(item.trackName),sourceCore=coreTitle(meta.title);
    if(title&&itemTitle===title)score+=300;
    else if(title&&itemCore&&itemCore===sourceCore)score+=220;
    else if(title&&itemTitle&&(itemTitle.includes(title)||title.includes(itemTitle)))score+=60;
    if(artist&&itemArtist===artist)score+=160;
    else if(artist&&itemArtist&&(itemArtist.includes(artist)||artist.includes(itemArtist)))score+=70;
    else if(artist&&itemArtist)score-=180;
    if(album&&itemAlbum===album)score+=140;
    else if(album&&itemAlbum&&(itemAlbum.includes(album)||album.includes(itemAlbum)))score+=80;
    else if(album&&itemAlbum)score-=120;
    if(resultHasVersion&&!sourceHasVersion)score-=80;
    if(duration&&item.trackTimeMillis){
      const difference=Math.abs(Number(item.trackTimeMillis)/1000-duration);
      score+=Math.max(-120,60-difference*4);
    }
    return score;
  }
  function trackIdentityKey(item){return item.trackId!=null?'id:'+String(item.trackId):[normalizeSearchText(item.trackName),normalizeSearchText(item.artistName),normalizeSearchText(item.collectionName),String(item.trackTimeMillis||'')].join('|');}
  function isConfidentMatch(item,meta,duration){
    const title=normalizeSearchText(meta.title),artist=normalizeSearchText(meta.artist),album=normalizeSearchText(meta.album);
    const candidateTitle=normalizeSearchText(item.trackName),candidateArtist=normalizeSearchText(item.artistName),candidateAlbum=normalizeSearchText(item.collectionName);
    if(!candidateTitle||!candidateArtist)return false;
    const titleMatches=!!title&&(candidateTitle===title||coreTitle(item.trackName)===coreTitle(meta.title));
    const artistMatches=!!artist&&(candidateArtist===artist||candidateArtist.includes(artist)||artist.includes(candidateArtist));
    const albumMatches=!!album&&!!candidateAlbum&&(candidateAlbum===album||candidateAlbum.includes(album)||album.includes(candidateAlbum));
    const available=[title,artist,album].filter(Boolean).length;
    if(!available||(title&&!titleMatches)||(artist&&!artistMatches)||(album&&!albumMatches))return false;
    const versionPattern=/\b(remix|rework|bootleg|mashup|nightcore|slowed|sped up|speed up|reverb|karaoke|cover|instrumental|live)\b/;
    if(title&&versionPattern.test(candidateTitle)&&!versionPattern.test(title))return false;
    const durationDifference=duration&&item.trackTimeMillis?Math.abs(Number(item.trackTimeMillis)/1000-duration):null;
    if(durationDifference!==null&&durationDifference>12)return false;
    /* Artist-only and album-only searches need close duration evidence; otherwise several tracks can match. */
    if(available===1&&!title&&(durationDifference===null||durationDifference>5))return false;
    return true;
  }
  async function fetchItunesMatches(meta,duration){
    const title=String(meta.title||'').trim(),artist=String(meta.artist||'').trim(),album=String(meta.album||'').trim();
    const queries=[
      title,artist,album,
      [title,artist].filter(Boolean).join(' '),
      [title,album].filter(Boolean).join(' '),
      [artist,album].filter(Boolean).join(' '),
      [title,artist,album].filter(Boolean).join(' ')
    ].map(query=>query.trim()).filter((query,index,all)=>query&&all.indexOf(query)===index);
    if(!queries.length)return [];
    const countries=['AU','US'];
    const requests=queries.flatMap(query=>countries.map(async country=>{
      const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
      try{
        const response=await fetch('https://itunes.apple.com/search?term='+encodeURIComponent(query)+'&entity=song&limit=200&country='+country,{signal:controller.signal,headers:{Accept:'application/json'}});
        if(!response.ok)throw new Error('iTunes search failed: '+response.status);
        const payload=await response.json();
        return Array.isArray(payload.results)?payload.results:[];
      }finally{clearTimeout(timer);}
    }));
    const settled=await Promise.allSettled(requests);
    let results=[],lastError=null;
    settled.forEach((result,index)=>{
      if(result.status==='fulfilled')results=results.concat(result.value);
      else{lastError=result.reason;console.warn('[KEFE iTunes search]',queries[Math.floor(index/countries.length)],countries[index%countries.length],result.reason?.name||result.reason);}
    });
    if(!results.length&&lastError)throw lastError;
    /* Query and country overlap is normal; deduplicate by catalogue identity. */
    const unique=new Map();
    results.forEach(item=>{
      if(!item||!item.trackName||!item.artistName)return;
      const key=item.trackId!=null?'id:'+String(item.trackId):[
        normalizeSearchText(item.trackName),normalizeSearchText(item.artistName),
        normalizeSearchText(item.collectionName),String(item.trackTimeMillis||'')
      ].join('|');
      const prior=unique.get(key);
      if(!prior||rankTrack(item,meta,duration)>rankTrack(prior,meta,duration))unique.set(key,item);
    });
    return [...unique.values()].sort((a,b)=>rankTrack(b,meta,duration)-rankTrack(a,meta,duration));
  }
  function setLyricsFromLines(lines,source){
    if(!lines.length)return false;
    const model=window.kefeLyricModel;
    const normalized=lines.map(line=>Number.isFinite(line.end)?{...line,endTime:line.end,manualEnd:true}:line);
    state.lines=model?model.finalize(normalized):normalized;
    state.appleLines=state.lines.map(line=>({...line,end:line.endTime}));
    lyricsInput.value=model?model.toLrc(state.lines,{words:true}):state.lines.map(line=>fmtLrc(line.time)+' '+line.text).join('\n');
    clearManualNotice();
    previewStage.classList.remove('is-empty');
    const status=document.getElementById('kefeLyricsStatus');
    if(status)status.textContent=source;
    draw();showTitleCard();
    window.dispatchEvent(new CustomEvent('kefe-lyrics-changed',{detail:{source:'load'}}));
    return true;
  }
  let lyricsRequest=0;
  let activeLyricsController=null;
  const manuallyEditedTrackFields=new Set();
  let uploadedTrackIdentification=null;
  async function loadAutomaticLyrics(){
    const title=songTitle.value.trim(),artist=songArtist.value.trim(),album=songAlbum.value.trim();
    const duration=Math.round(Number(audio.duration)||Number(songAlbum.dataset.trackDuration)||0);
    const status=document.getElementById('kefeLyricsStatus');
    if(!title){showManualNotice('Enter the song title so lyrics can be searched. Adding the artist improves match accuracy.');return false;}
    const request=++lyricsRequest;
    if(activeLyricsController)activeLyricsController.abort();
    let controller=new AbortController();
    activeLyricsController=controller;
    let timeout=null;
    let acceptJson={signal:controller.signal,headers:{Accept:'application/json'}};
    const freshRequest=()=>{
      clearTimeout(timeout);
      controller=new AbortController();
      activeLyricsController=controller;
      timeout=setTimeout(()=>controller.abort(),8000);
      acceptJson={signal:controller.signal,headers:{Accept:'application/json'}};
    };
    const attempt=async(name,fn)=>{
      if(request!==lyricsRequest)return true;
      freshRequest();
      try{return await fn();}
      catch(error){console.warn('[KEFE lyrics] '+name+' failed:',error?.name||error);return false;}
    };

    const tryLines=lines=>{
      if(request!==lyricsRequest)return true;
      return setLyricsFromLines(lines,'Synchronised lyrics found in LRCLIB, a community lyrics database. Check that you have the right to use them.');
    };

    const tryLrclib=async()=>{
      if(!artist)return false;
      const response=await fetch('https://lrclib.net/api/get?'+new URLSearchParams({track_name:title,artist_name:artist,...(album?{album_name:album}:{}),...(duration?{duration:String(duration)}:{})}),acceptJson);
      if(!response.ok)return false;
      const payload=await response.json();
      return tryLines(parseAppleLrc(String(payload?.syncedLyrics||'')));
    };
    const pickLrclib=async query=>{
      const response=await fetch('https://lrclib.net/api/search?'+new URLSearchParams(query),acceptJson);
      if(!response.ok)return false;
      const wantArtist=normalizeSearchText(artist),wantTitle=coreTitle(title);
      let list=(await response.json()).filter(item=>{
        if(!item||!item.syncedLyrics)return false;
        const a=normalizeSearchText(item.artistName),t=coreTitle(item.trackName);
        const artistMatches=!wantArtist||(a&&(a.includes(wantArtist)||wantArtist.includes(a)));
        return artistMatches&&t&&wantTitle&&(t===wantTitle||t.includes(wantTitle)||wantTitle.includes(t));
      });
      if(duration)list=list.filter(item=>Math.abs((item.duration||0)-duration)<=8);
      if(!list.length)return false;
      if(!wantArtist&&!duration&&list.length!==1)return false;
      if(duration)list.sort((a,b)=>Math.abs((a.duration||0)-duration)-Math.abs((b.duration||0)-duration));
      return tryLines(parseAppleLrc(String(list[0].syncedLyrics)));
    };
    const tryLrclibSearch=()=>pickLrclib({track_name:title,...(artist?{artist_name:artist}:{})});
    const tryLrclibQuery=()=>pickLrclib({q:[title,artist].filter(Boolean).join(' ')});

    try{
      if(status)status.textContent='Finding synchronised lyrics…';
      if(artist&&await attempt('lrclib',tryLrclib))return true;
      if(await attempt('lrclib-search',tryLrclibSearch))return true;
      if(await attempt('lrclib-query',tryLrclibQuery))return true;
      showLyricsMissing();
      return false;
    }catch(error){
      if(request===lyricsRequest&&status)status.textContent=error?.name==='AbortError'?'Lyrics search timed out.':'Could not retrieve synchronised lyrics.';
      console.warn('[KEFE automatic lyrics]',error);
      return false;
    }finally{
      clearTimeout(timeout);
      if(activeLyricsController===controller)activeLyricsController=null;
    }
  }
  function showManualNotice(text){
    let n=document.getElementById('kefeManualNotice');
    if(!n){
      n=document.createElement('div');
      n.id='kefeManualNotice';n.setAttribute('role','status');
      n.className='kefe-notice shad-alert';
      n.dataset.slot='alert';
      const icon=document.createElement('span');
      icon.className='shad-manual-notice-icon';
      icon.setAttribute('aria-hidden','true');
      icon.innerHTML=window.kefeIcon?window.kefeIcon('info'):'<span data-kefe-icon="info" aria-hidden="true"></span>';
      const desc=document.createElement('div');
      desc.className='shad-alert-description';
      desc.dataset.slot='alert-description';
      n.append(icon,desc);
      const anchor=songTitle.closest('label,.kefe-field,.kefe-row,div')||songTitle;
      anchor.parentNode.insertBefore(n,anchor);
    }
    const desc=n.querySelector('[data-slot="alert-description"]');
    if(desc)desc.textContent=text; else n.textContent=text;
    n.hidden=false;
  }
  function clearManualNotice(){const n=document.getElementById('kefeManualNotice');if(n)n.hidden=true;}
  function setLyricsStatus(text){const el=document.getElementById('kefeLyricsStatus');if(el)el.textContent=text;}
  function promptManualDetails(searchFailed=false){
    const msg=searchFailed
      ?'Track identification could not be completed. Your uploaded file is still available.'
      :'KEFE could not identify this uploaded audio. You can edit its metadata manually, but Find Your Song will only confirm matches identified from the uploaded file.';
    showManualNotice(msg);setLyricsStatus(msg);
    const mediaPanel=document.querySelector('.kefe-panel[data-panel-view="media"]');
    if(mediaPanel&&mediaPanel.classList.contains('active')){
      openEditorPanel('media');
      try{songTitle.focus();}catch(_){}
    }
  }
  function showLyricsMissing(){
    setLyricsStatus('No synchronised lyrics found for this track. Check the track details or open Lyrics to upload an .lrc file.');
  }
  async function recognizeUploadedAudio(file){
    /* Prefer a server-side proxy so private provider credentials never ship to the
       browser. The proxy accepts multipart "file" and returns AudD-compatible JSON.
       Direct-token mode is for local testing only. */
    if(!file)return null;
    if(file.size>10*1024*1024){
      setLyricsStatus('Audio recognition service accepts files up to 10 MB. Trying embedded metadata, filename and catalogue matching instead.');
      return null;
    }
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),15000);
    try{
      const body=new FormData();
      const proxy=String(window.KEFE_AUDIO_RECOGNITION_ENDPOINT||'').trim();
      const token=String(window.KEFE_AUDIO_RECOGNITION_TOKEN||'').trim();
      if(!proxy&&!token)return null;
      if(!proxy)body.append('api_token',token);
      body.append('file',file,file.name||'upload');
      body.append('return','apple_music');
      const response=await fetch(proxy||'https://api.audd.io/',{method:'POST',body,signal:controller.signal});
      if(!response.ok)throw new Error('Audio recognition failed: '+response.status);
      const payload=await response.json();
      if(payload.status!=='success')throw new Error(payload.error?.error_message||'Audio recognition service rejected the file');
      const result=payload.result;
      return result&&result.title&&result.artist?result:null;
    }finally{clearTimeout(timeout);}
  }
  async function identifyAndLoadTrack(file){
    const uploadId=mediaObjectUrl;
    uploadedTrackIdentification=null;
    const mediaTrack=document.getElementById('kefeMediaTrack');
    if(mediaTrack)mediaTrack.classList.remove('is-identified');
    songAlbum.dataset.platformId='';
    try{
      setLyricsStatus('Identifying track…');
      let recognized=null;
      try{recognized=await recognizeUploadedAudio(file);}
      catch(error){console.warn('[KEFE audio recognition]',error);}
      if(mediaObjectUrl!==uploadId)return;
      const embedded=await readEmbeddedMetadata(file);
      if(mediaObjectUrl!==uploadId)return;
      if(embeddedArtworkObjectUrl){URL.revokeObjectURL(embeddedArtworkObjectUrl);embeddedArtworkObjectUrl='';}
      delete songAlbum.dataset.embeddedArtUrl;
      if(embedded.artworkBlob){embeddedArtworkObjectUrl=URL.createObjectURL(embedded.artworkBlob);songAlbum.dataset.embeddedArtUrl=embeddedArtworkObjectUrl;}
      const named=filenameMetadata(file);
      const meta={
        title:recognized?.title||embedded.title||named.title||'',
        artist:recognized?.artist||embedded.artist||named.artist||'',
        album:recognized?.album||embedded.album||'',
        year:(recognized?.release_date?String(recognized.release_date).slice(0,4):'')||embedded.year||''
      };
      /* User edits may change the display, but never seed or alter identification evidence. */
      if(!manuallyEditedTrackFields.has('title'))songTitle.value=meta.title;
      if(!manuallyEditedTrackFields.has('artist'))songArtist.value=meta.artist;
      if(!manuallyEditedTrackFields.has('album'))songAlbum.value=meta.album;
      if(!manuallyEditedTrackFields.has('year'))songYear.value=meta.year;
      if(recognized){
        const apple=recognized.apple_music||{};
        songAlbum.dataset.artUrl=normalizeArtworkUrl(apple.artworkUrl100||apple.artworkUrl||apple.artwork?.url||'');
        songAlbum.dataset.trackDuration=apple.trackTimeMillis?String(Math.round(Number(apple.trackTimeMillis)/1000)):'';
        songAlbum.dataset.platformId=apple.trackId?String(apple.trackId):'';
        if(mediaTrack)mediaTrack.classList.add('is-identified');
      }
      if(songAlbum.dataset.embeddedArtUrl){songAlbum.dataset.artUrl=songAlbum.dataset.embeddedArtUrl;}
      updateMediaTrack();updateTitleCard();
      if(!songAlbum.dataset.artUrl)scheduleTitleArtworkLookup(meta);
      if(!recognized)setLyricsStatus('Identifying track…');
      const duration=Number(audio.duration)||0;
      let matches=[],catalogueSearchFailed=false;
      try{matches=await fetchItunesMatches(meta,duration);}
      catch(error){catalogueSearchFailed=true;console.warn('[KEFE iTunes identification]',error);}
      if(mediaObjectUrl!==uploadId)return;
      const confidentMatches=matches.filter(item=>isConfidentMatch(item,meta,duration));
      const uniqueConfident=new Map();
      confidentMatches.forEach(item=>{
        const key=item.trackId!=null?'id:'+String(item.trackId):[
          normalizeSearchText(item.trackName),normalizeSearchText(item.artistName),
          normalizeSearchText(item.collectionName),String(item.trackTimeMillis||'')
        ].join('|');
        if(!uniqueConfident.has(key))uniqueConfident.set(key,item);
      });
      const confidentTracks=[...uniqueConfident.values()];
      uploadedTrackIdentification={uploadId,meta:{...meta},duration,candidateKeys:new Set(confidentTracks.map(trackIdentityKey))};
      const availableIdentifiers=[meta.title,meta.artist,meta.album].filter(value=>String(value||'').trim()).length;
      const best=availableIdentifiers===1&&confidentTracks.length!==1?null:(confidentTracks[0]||null);
      if(meta.title||meta.artist||meta.album){
        const searchMessage=catalogueSearchFailed?'Track search failed. Your uploaded file is still available. Check your connection and try again.':undefined;
        renderSongSuggestions(confidentTracks,{excludeCurrent:false,query:[meta.title,meta.artist,meta.album].filter(Boolean).join(' '),statusMessage:searchMessage});
        /* Catalogue results are suggestions only until the user confirms the uploaded audio's identity. */
        updateMediaTrack();updateTitleCard();showTitleCard();
        setLyricsStatus(best
          ?'Possible identification found. Confirm the matching song below to verify your uploaded audio.'
          :recognized
            ?'Audio recognition found track details, but no catalogue match could be confirmed.'
            :catalogueSearchFailed
              ?'Track details were read from your file, but catalogue matching failed.'
              :'No confident song identification was found for this upload.');
      }else{
        promptManualDetails(catalogueSearchFailed);
        updateMediaTrack();updateTitleCard();showTitleCard();
        if(file.size>10*1024*1024&&!recognized)setLyricsStatus('Audio recognition was skipped because this file exceeds the provider’s 10 MB limit. Enter the track title and artist or choose a matching result.');
      }
    }catch(error){
      console.warn('[KEFE track identification]',error);
      if(mediaObjectUrl===uploadId){updateMediaTrack();updateTitleCard();showTitleCard();promptManualDetails(true);}
    }
  }
  async function handleLrcFile(file){
    cancelLyricsForManualEdit();
    const request=lyricsRequest;
    try{
      const bytes=new Uint8Array(await file.arrayBuffer());
      if(request!==lyricsRequest)return false;
      let encoding='utf-8',start=0;
      if(bytes.length>=3&&bytes[0]===0xef&&bytes[1]===0xbb&&bytes[2]===0xbf)start=3;
      else if(bytes.length>=2&&bytes[0]===0xff&&bytes[1]===0xfe){encoding='utf-16le';start=2;}
      else if(bytes.length>=2&&bytes[0]===0xfe&&bytes[1]===0xff){encoding='utf-16be';start=2;}
      else{
        const sample=bytes.slice(0,Math.min(bytes.length,4096));
        let evenNulls=0,oddNulls=0;
        for(let i=0;i<sample.length;i++)if(sample[i]===0){if(i%2)oddNulls++;else evenNulls++;}
        if(oddNulls>sample.length*.15)encoding='utf-16le';
        else if(evenNulls>sample.length*.15)encoding='utf-16be';
      }
      let text=new TextDecoder(encoding).decode(bytes.slice(start)).replace(/^\uFEFF/,'').replace(/\0/g,'').trim();
      if(text.includes('\uFFFD')){
        try{text=new TextDecoder('windows-1252').decode(bytes.slice(start)).replace(/^\uFEFF/,'').replace(/\0/g,'').trim();}catch(_){}
      }
      const model=window.kefeLyricModel;
      const isTtml=/^<(?:\?xml\b|!?DOCTYPE\b|[\w.-]+:)?[\s\S]*$/i.test(text)&&/<(?:[\w.-]+:)?tt(?:\s|>)/i.test(text);
      const lines=isTtml?parseAppleTTML(text):(model?.parseLrc(text)||parseLrcText(text));
      if(!lines.length){
        setLyricsStatus('No timed lyrics found in '+file.name+'. Check that it contains LRC timestamps such as [01:23.45] or enhanced word timestamps such as <01:23.45>.');
        openEditorPanel('lyrics');
        return false;
      }
      lyricsRequest++;
      return setLyricsFromLines(lines,'Loaded lyrics from '+file.name+'.');
    }catch(error){
      console.warn('[KEFE LRC upload]',error);
      setLyricsStatus('Could not read that lyrics file.');
      openEditorPanel('lyrics');
      return false;
    }
  }
  function ensureLyricsTools(){
    if(document.getElementById('kefeLyricsTools')||!lyricsInput.parentNode)return;
    const bar=document.createElement('div');
    bar.id='kefeLyricsTools';
    bar.className='kefe-lyrics-tools';
    const find=document.createElement('button');
    find.type='button';find.id='kefeFindLyrics';find.textContent='Find lyrics';find.className='kefe-btn shad-btn shad-btn--outline';find.dataset.slot='button';find.dataset.variant='outline';find.dataset.size='default';
    const upload=document.createElement('button');
    upload.type='button';upload.id='kefeUploadLrc';upload.textContent='Upload lyrics';upload.className='kefe-btn shad-btn shad-btn--outline';upload.dataset.slot='button';upload.dataset.variant='outline';upload.dataset.size='default';
    const input=document.createElement('input');
    input.type='file';input.id='kefeLrcInput';input.accept='.lrc,.ttml,.xml,.txt,text/plain';input.hidden=true;
    const step=document.createElement('div');step.className='kefe-label kefe-step-label';step.textContent='1 · Get lyrics';
    const hint=document.createElement('div');hint.className='kefe-meta';hint.textContent='Find them, upload a timed file, or paste below.';
    bar.append(step,hint,find,upload,input);
    if(!document.getElementById('kefeLyricsStatus')){
      const st=document.createElement('span');
      st.id='kefeLyricsStatus';st.className='kefe-meta';
      bar.appendChild(st);
    }
    lyricsInput.parentNode.insertBefore(bar,lyricsInput);
    find.addEventListener('click',()=>{
      if(!songTitle.value.trim()||!songArtist.value.trim()){
        promptManualDetails([]);
        return;
      }
      loadAutomaticLyrics();
    });
    upload.addEventListener('click',()=>input.click());
    input.addEventListener('change',()=>{
      const file=input.files?.[0];
      input.value='';
      if(file)handleLrcFile(file);
    });
  }
  const cancelLyricsForManualEdit=()=>{
    lyricsRequest++;
    if(activeLyricsController){activeLyricsController.abort();activeLyricsController=null;}
  };
  // All model mutations (typing, studio, auto-sync, imports and restore) invalidate older work.
  window.addEventListener('kefe-lyrics-changed',cancelLyricsForManualEdit);
  songTitle.addEventListener('input',()=>{manuallyEditedTrackFields.add('title');cancelLyricsForManualEdit();clearTitleArtwork();scheduleTitleArtworkLookup();updateTitleCard();});
  songArtist.addEventListener('input',()=>{manuallyEditedTrackFields.add('artist');cancelLyricsForManualEdit();clearTitleArtwork();scheduleTitleArtworkLookup();updateTitleCard();});
  songAlbum.addEventListener('input',()=>{manuallyEditedTrackFields.add('album');clearTitleArtwork();scheduleTitleArtworkLookup();updateTitleCard();});
  songYear.addEventListener('input',()=>{manuallyEditedTrackFields.add('year');updateTitleCard();});
  lyricsInput.addEventListener('input',parseLyrics);
  fontSelect.addEventListener('change',()=>{
    state.fontOverride=fontSelect.value;
    saveEffectFont(state.effect,state.fontOverride);
    const effectFont=window.KEFE_TYPE?.effects?.[state.effect]?.family||'System UI';
    document.getElementById('fontMeta').textContent=fontSelect.value?'Selected font · '+fontSelect.value:'Effect font · '+effectFont;
    draw();syncFontOptions();
  });

  const uploadZone=document.getElementById('kefeUploadZone');
  const mediaInput=document.getElementById('mediaInput');
  let mediaUploadRow=null;
  if(uploadZone&&mediaInput){
    uploadZone.classList.add('shad-dropzone');
    uploadZone.dataset.slot='dropzone';
    if(!uploadZone.querySelector('.shad-upload-symbol')){
      uploadZone.insertAdjacentHTML('afterbegin','<span class="shad-upload-symbol" aria-hidden="true"><span data-kefe-icon="upload" aria-hidden="true"></span></span>');
      uploadZone.insertAdjacentHTML('beforeend','<span class="shad-upload-browse">Browse files</span>');
    }
    mediaUploadRow=uploadZone.parentElement.querySelector('.shad-upload-file');
    if(!mediaUploadRow){
      mediaUploadRow=document.createElement('div');
      mediaUploadRow.className='shad-upload-file';
      mediaUploadRow.hidden=true;
      mediaUploadRow.setAttribute('aria-live','polite');
      mediaUploadRow.innerHTML='<span class="shad-upload-file-icon" aria-hidden="true"><span data-kefe-icon="file-text" aria-hidden="true"></span></span><span class="shad-upload-file-copy"><span class="shad-upload-file-name"></span><span class="shad-upload-file-meta"></span></span><span class="shad-upload-file-status"><span class="shad-upload-status-dot"></span><span>Ready to use</span></span>';
      uploadZone.insertAdjacentElement('afterend',mediaUploadRow);
    }
    uploadZone.addEventListener('dragover',event=>{event.preventDefault();uploadZone.classList.add('is-dragging')});
    uploadZone.addEventListener('dragleave',()=>uploadZone.classList.remove('is-dragging'));
    uploadZone.addEventListener('drop',event=>{event.preventDefault();uploadZone.classList.remove('is-dragging');const file=event.dataTransfer?.files?.[0];if(!file)return;mediaInput.files=event.dataTransfer.files;mediaInput.dispatchEvent(new Event('change',{bubbles:true}))});
  }
  mediaInput.addEventListener('change',e=>{
    const file=e.target.files?.[0];if(!file)return;
    if(/\.(lrc|ttml|xml|txt)$/i.test(file.name)||file.type==='text/plain'){handleLrcFile(file);e.target.value='';return;}
    if(mediaObjectUrl)URL.revokeObjectURL(mediaObjectUrl);
    if(embeddedArtworkObjectUrl){URL.revokeObjectURL(embeddedArtworkObjectUrl);embeddedArtworkObjectUrl='';}
    delete songAlbum.dataset.embeddedArtUrl;
    mediaObjectUrl=URL.createObjectURL(file);
    // Load the default album-palette gradient as soon as a new audio upload is selected.
    // The background layer reads the album artwork asynchronously when identification finishes.
    if(window.kefeBackground?.setMode)window.kefeBackground.setMode('gradient');
    /* Invalidate pending artwork work and remove the previous song's cover. */
    clearTitleArtwork();
    delete songAlbum.dataset.platformId;delete songAlbum.dataset.trackDuration;
    /* Invalidate pending work from the previous upload immediately. */
    const uploadToken=++activeUploadToken;
    lyricsRequest++;
    if(activeLyricsController){activeLyricsController.abort();activeLyricsController=null;}
    if(titleArtworkTimer){clearTimeout(titleArtworkTimer);titleArtworkTimer=null;}
    titleArtworkRequest++;
    manuallyEditedTrackFields.clear();
    previewStage.classList.remove('is-empty');
    songTitle.value=file.name.replace(/\.[^.]+$/,'').replace(/[._]+/g,' ').trim();
    songArtist.value='';songAlbum.value='';songYear.value='';
    state.appleLines=[];state.lines=[];lyricsInput.value='';clearManualNotice();
    window.dispatchEvent(new CustomEvent('kefe-lyrics-changed',{detail:{source:'reset'}}));
    delete songAlbum.dataset.artUrl;delete songAlbum.dataset.trackDuration;delete songAlbum.dataset.platformId;
    const status=document.getElementById('kefeLyricsStatus');if(status)status.textContent='Audio selected — loading track information…';
    const uploadName=uploadZone?.querySelector('.kefe-upload-name');if(uploadName)uploadName.textContent=file.name;
    if(mediaUploadRow){
      mediaUploadRow.querySelector('.shad-upload-file-name').textContent=file.name;
      const size=file.size<1024*1024?(file.size/1024).toFixed(0)+' KB':(file.size/(1024*1024)).toFixed(1)+' MB';
      mediaUploadRow.querySelector('.shad-upload-file-meta').textContent=(file.type.startsWith('video/')?'Video':'Audio')+' · '+size;
      mediaUploadRow.hidden=false;
      uploadZone.classList.add('has-selected-file');
    }
    /* Show the selected file immediately; metadata lookup must not control whether the upload appears. */
    const mediaTrack=document.getElementById('kefeMediaTrack');
    if(mediaTrack){
      const trackTitle=document.getElementById('kefeMediaTrackTitle');
      const trackArtist=document.getElementById('kefeMediaTrackArtist');
      const trackAlbum=document.getElementById('kefeMediaTrackAlbum');
      const trackYear=document.getElementById('kefeMediaTrackYear');
      if(trackTitle)trackTitle.textContent=songTitle.value||file.name;
      if(trackArtist)trackArtist.textContent='Reading artist…';
      if(trackAlbum)trackAlbum.textContent='';
      if(trackYear)trackYear.textContent='';
      mediaTrack.hidden=false;
      mediaTrack.classList.remove('is-identified');
      mediaTrack.setAttribute('aria-live','polite');
    }
    updateMediaTrack();
    if(window.kefeCarousel?.setLocalUpload)window.kefeCarousel.setLocalUpload({trackName:songTitle.value||file.name,artistName:'',collectionName:'',fileName:file.name},true);
    video.onplay=null;video.muted=true;
    const loadUrl=mediaObjectUrl;
    audio.src=mediaObjectUrl;audio.load();
    if(file.type.startsWith('video/')){video.src=mediaObjectUrl;video.load();}else{video.removeAttribute('src');video.load();}
    const onDecodeError=()=>{
      if(mediaObjectUrl!==loadUrl||activeUploadToken!==uploadToken)return;
      uploadZone?.classList.remove('kefe-confirmed-container');
      const msg='This browser cannot play that file. Try MP3, M4A, WAV or MP4.';
      setLyricsStatus(msg);
      window.kefeAlert?.(msg,{variant:'destructive',title:'Media could not be decoded'});
      if(uploadName)uploadName.textContent='Could not read '+file.name;
      if(mediaTrack){
        mediaTrack.hidden=false;
        const trackArtist=document.getElementById('kefeMediaTrackArtist');
        if(trackArtist)trackArtist.textContent='File could not be decoded';
      }
      previewStage.classList.add('is-empty');
     };
    audio.addEventListener('error',onDecodeError,{once:true});
    audio.addEventListener('loadedmetadata',async function identifyOnce(){
      audio.removeEventListener('loadedmetadata',identifyOnce);
      if(mediaObjectUrl!==loadUrl||activeUploadToken!==uploadToken)return;
      uploadZone?.classList.add('kefe-confirmed-container');
      if(mediaTrack){
        mediaTrack.hidden=false;
        mediaTrack.classList.add('is-identified');
        const trackArtist=document.getElementById('kefeMediaTrackArtist');
        if(trackArtist&&(!trackArtist.textContent||trackArtist.textContent==='Reading artist…'))trackArtist.textContent='Audio ready';
      }
      audio.removeEventListener('error',onDecodeError);
      if(!Number.isFinite(audio.duration)){
        // Some WebM/streamed files report Infinity; seeking far forces the real duration.
        await new Promise(resolve=>{
          const done=()=>{audio.removeEventListener('durationchange',check);clearTimeout(timer);resolve();};
          const check=()=>{if(Number.isFinite(audio.duration))done();};
          const timer=setTimeout(done,3000);
          audio.addEventListener('durationchange',check);
          audio.currentTime=1e101;
        });
        audio.currentTime=0;
        if(mediaObjectUrl!==loadUrl||activeUploadToken!==uploadToken)return;
      }
      if(!Number.isFinite(audio.duration)||audio.duration<=0){
        onDecodeError();
        return;
      }
      range.max=String(audio.duration);timeEnd.textContent=fmt(Number(range.max));updateTime();
      identifyAndLoadTrack(file);
    });
    updateTitleCard();
    queueMicrotask(()=>{e.target.value='';});
  });

  // Keep the earlier async play handler; it resumes suspended audio and reports playback errors.
  /* Native iOS bridge is separate from the Apple Music renderer. It sends only track metadata
     and the currently timed lyric to the host app; Safari ignores this when no bridge exists. */
  let lockScreenLastKey='';
  let lockScreenLyricsVersion=0;
  let lockScreenLines=[];
  function cacheLockScreenLyrics(){
    lockScreenLines=state.lines.map(line=>({text:String(line?.text||''),time:Number(line?.time)||0}));
    lockScreenLyricsVersion++;
  }
  function publishKefeLockScreen(action='update'){
    const bridge=window.webkit?.messageHandlers?.kefeLockScreen;
    if(!bridge||typeof bridge.postMessage!=='function')return;
    const time=Math.max(0,(audio.src?audio.currentTime:state.time));
    let activeIndex=-1;
    for(let i=0;i<state.lines.length;i++){
      if(time>=Number(state.lines[i]?.time||0))activeIndex=i;
      else break;
    }
    const current=activeIndex>=0?state.lines[activeIndex]:null;
    const next=activeIndex>=0?state.lines[activeIndex+1]:state.lines[0];
    const payload={
      action,
      title:songTitle.value.trim()||'KEFE',
      artist:songArtist.value.trim()||'',
      album:songAlbum.value.trim()||'',
      artworkURL:songAlbum.dataset.artUrl||'',
      trackID:audio.currentSrc||audio.src||'',
      currentLine:String(current?.text||''),
      nextLine:String(next?.text||''),
      lines:lockScreenLines,
      lyricsVersion:lockScreenLyricsVersion,
      currentTime:time,
      playbackRate:audio.playbackRate||1,
      duration:Number.isFinite(audio.duration)?audio.duration:0,
      isPlaying:!audio.paused&&!audio.ended
    };
    const key=[payload.title,payload.artist,payload.currentLine,payload.nextLine,payload.isPlaying,payload.lyricsVersion,action].join('\u001f');
    if(action==='update'&&key===lockScreenLastKey)return;
    lockScreenLastKey=key;
    try{bridge.postMessage(payload);}catch(error){console.warn('[KEFE native Lock Screen bridge]',error);}
  }
  window.kefePublishLockScreen=publishKefeLockScreen;
  window.addEventListener('kefe-lyrics-changed',()=>{
    cacheLockScreenLyrics();
    publishKefeLockScreen('update');
  });
  [songTitle,songArtist,songAlbum].forEach(input=>input?.addEventListener('change',()=>publishKefeLockScreen('metadata')));
  if(songAlbum)new MutationObserver(()=>publishKefeLockScreen('metadata')).observe(songAlbum,{attributes:true,attributeFilter:['data-art-url']});
  audio.addEventListener('ratechange',()=>publishKefeLockScreen('seek'));
  audio.addEventListener('timeupdate',()=>{
    if(audio.paused){
      state.time=audio.currentTime;range.value=state.time;updateTime();
    }
  });
  /* audio.currentTime only advances in coarse steps; interpolate with the frame clock so line transitions animate smoothly. */
  const clk={est:-1,last:0};
  function smoothTime(){
    /* Monotonic frame clock: advances with the display, gently steered toward audio.currentTime (which is stepped
       and slightly jittery) so it never rewinds mid-transition; snaps only on a real seek. */
    const now=performance.now(),t=audio.currentTime,rate=audio.playbackRate||1;
    if(clk.est<0||Math.abs(t-clk.est)>0.3){clk.est=t;}
    else{
      const prev=clk.est;
      clk.est+=Math.min(0.1,(now-clk.last)/1000)*rate;
      clk.est+=(t-clk.est)*0.06;
      if(clk.est<prev)clk.est=prev;
    }
    clk.last=now;
    return clk.est;
  }
  let syncPreviewRaf=0;
  function syncPreview(){
    syncPreviewRaf=0;
    if(document.hidden||!audio.src||audio.paused)return;
    state.time=smoothTime();
    range.value=state.time;
    updateTime();
    publishKefeLockScreen('update');
    draw();
    syncPreviewRaf=requestAnimationFrame(syncPreview);
  }
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden&&audio.src&&!audio.paused&&!syncPreviewRaf)syncPreviewRaf=requestAnimationFrame(syncPreview);
  });
  audio.addEventListener('play',()=>{
    clk.est=-1;updatePlayButton();
    if(video.src){
      video.currentTime=audio.currentTime;
      video.play().catch(err=>console.warn('[KEFE video]',err));
    }
    if(audio.currentTime<=0.08&&titleCardShownFor!==mediaObjectUrl)showTitleCard();
    publishKefeLockScreen('start');
    if(!syncPreviewRaf)syncPreviewRaf=requestAnimationFrame(syncPreview);
  });
  audio.addEventListener('pause',()=>{
    updatePlayButton();
    if(video.src&&!video.paused)video.pause();
    publishKefeLockScreen('pause');
  });
  audio.addEventListener('ended',()=>{
    updatePlayButton();
    if(video.src&&!video.paused)video.pause();
    publishKefeLockScreen('end');
  });
  audio.addEventListener('seeked',()=>{
    if(video.src)video.currentTime=audio.currentTime;
    draw();
    publishKefeLockScreen('seek');
  });
  range.addEventListener('input',()=>{
    state.time=Number(range.value);
    if(audio.src)audio.currentTime=state.time;
    if(video.src)video.currentTime=state.time;
    updateTime();draw();
  });
  let exportTap=null,exporting=false,lastExportObjectUrl='';
  let exportProgressModal=null,exportProgressFill=null,exportProgressValue=null,exportProgressStage=null,exportProgressCancel=null,exportProgressCancelHandler=null,exportProgressUsesShadcn=false;
  function ensureExportProgressModal(){
    if(exportProgressModal)return;
    exportProgressModal=document.createElement('section');
    exportProgressModal.className='kefe-export-overlay';
    exportProgressModal.id='kefeExportProgress';
    exportProgressModal.hidden=true;
    exportProgressModal.setAttribute('role','dialog');
    exportProgressModal.setAttribute('aria-modal','true');
    exportProgressModal.setAttribute('aria-labelledby','kefeExportTitle');
    exportProgressModal.innerHTML='<div class="kefe-export-card"><div class="kefe-export-eyebrow">KEFE · EXPORT</div><h2 id="kefeExportTitle">Rendering your video</h2><p class="kefe-export-intro">Keep this tab open while KEFE renders and packages your video.</p><div class="kefe-export-summary"><div class="kefe-export-summary-head"><span>EXPORT SUMMARY</span><span id="kefeExportState">Preparing</span></div><div class="kefe-export-track"><span id="kefeExportTrackTitle"></span><span id="kefeExportTrackArtist"></span></div><div class="kefe-export-details"><div><span>FORMAT</span><strong id="kefeExportFormat">—</strong></div><div><span>RESOLUTION</span><strong id="kefeExportResolution">—</strong></div><div><span>ASPECT RATIO</span><strong id="kefeExportAspect">—</strong></div><div><span>DURATION</span><strong id="kefeExportDuration">—</strong></div><div><span>FRAME RATE</span><strong id="kefeExportFps">60 FPS</strong></div><div><span>AUDIO</span><strong id="kefeExportAudio">Included when supported</strong></div></div></div><div class="kefe-export-progress-label"><span id="kefeExportStage">Preparing render</span><strong id="kefeExportPercent">1%</strong></div><div class="kefe-export-progress" role="progressbar" aria-label="Video export progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="1"><span id="kefeExportFill"></span></div><p class="kefe-export-footnote" id="kefeExportFootnote">Progress follows the track render; final packaging may take a moment.</p><div class="kefe-export-actions"><button type="button" class="kefe-btn" id="kefeExportCancel" hidden>Cancel export</button><button type="button" class="kefe-export-close" id="kefeExportClose" hidden>Close</button></div></div>';
    document.body.appendChild(exportProgressModal);
    exportProgressFill=exportProgressModal.querySelector('#kefeExportFill');
    exportProgressValue=exportProgressModal.querySelector('#kefeExportPercent');
    exportProgressStage=exportProgressModal.querySelector('#kefeExportStage');
    exportProgressCancel=exportProgressModal.querySelector('#kefeExportCancel');
    exportProgressCancel.addEventListener('click',()=>{
      if(typeof exportProgressCancelHandler==='function'){
        exportProgressCancel.disabled=true;
        exportProgressCancel.textContent='Cancelling…';
        exportProgressCancelHandler();
      }
    });
    exportProgressModal.querySelector('#kefeExportClose').addEventListener('click',()=>{exportProgressModal.hidden=true;});
  }
  /* Plain-language time left, rounded so it doesn't flicker. Empty until there is enough progress to estimate from. */
  function leftText(seconds){
    let s=Math.max(5,Math.ceil(seconds/5)*5);
    if(s>=3600)return Math.floor(s/3600)+' h '+Math.round((s%3600)/60)+' min';
    if(s>=60){const m=Math.floor(s/60),r=s%60;return m+' min'+(r?' '+r+' s':'');}
    return s+' s';
  }
  function etaText(startMs,fraction){
    const elapsed=(performance.now()-startMs)/1000;
    if(!startMs||fraction<0.03||fraction>=1||elapsed<4)return '';
    return ' · about '+leftText(elapsed*(1-fraction)/fraction)+' left';
  }
  let renderEtaStart=0;
  function setExportProgress(value,stage){
    if(exportProgressUsesShadcn){window.kefeExportDialog.progress(value,stage);return;}
    ensureExportProgressModal();
    const percent=Math.max(1,Math.min(100,Math.round(Number(value)||1)));
    exportProgressFill.style.width=percent+'%';
    exportProgressValue.textContent=percent+'%';
    exportProgressStage.textContent=stage||'Rendering video';
    const bar=exportProgressModal.querySelector('[role="progressbar"]');
    bar.setAttribute('aria-valuenow',String(percent));
  }
  function openExportProgress({title,artist,format,resolution,aspect,duration,fps,onCancel,note}){
    exportProgressUsesShadcn=!!window.kefeExportDialog;
    if(exportProgressUsesShadcn){window.kefeExportDialog.open({title,artist,format,resolution,aspect,duration,fps,onCancel,note});return;}
    ensureExportProgressModal();
    exportProgressModal.hidden=false;
    exportProgressModal.querySelector('#kefeExportTitle').textContent='Rendering your video';
    exportProgressModal.querySelector('#kefeExportState').textContent='In progress';
    exportProgressModal.querySelector('#kefeExportTrackTitle').textContent=title||'Untitled project';
    exportProgressModal.querySelector('#kefeExportTrackArtist').textContent=artist||'Unknown artist';
    exportProgressModal.querySelector('#kefeExportFormat').textContent=format.toUpperCase();
    exportProgressModal.querySelector('#kefeExportResolution').textContent=resolution;
    exportProgressModal.querySelector('#kefeExportAspect').textContent=aspect;
    exportProgressModal.querySelector('#kefeExportDuration').textContent=duration;
    const fpsEl=exportProgressModal.querySelector('#kefeExportFps');if(fpsEl)fpsEl.textContent=(fps||60)+' FPS';
    exportProgressModal.querySelector('#kefeExportAudio').textContent='Audio track included';
    exportProgressModal.querySelector('#kefeExportFootnote').textContent=note||'Keep this tab open. The download will start automatically when rendering finishes.';
    exportProgressCancelHandler=typeof onCancel==='function'?onCancel:null;
    exportProgressCancel.hidden=!exportProgressCancelHandler;
    exportProgressCancel.disabled=false;
    exportProgressCancel.textContent='Cancel export';
    const close=exportProgressModal.querySelector('#kefeExportClose');close.hidden=true;
    setExportProgress(1,'Preparing export');
  }
  function finishExportProgress(success,message,download){
    if(exportProgressUsesShadcn){window.kefeExportDialog.finish(success,message,download);return;}
    if(!exportProgressModal)return;
    exportProgressCancelHandler=null;
    if(exportProgressCancel)exportProgressCancel.hidden=true;
    exportProgressModal.querySelector('#kefeExportTitle').textContent=success?'Export complete':'Export failed';
    exportProgressModal.querySelector('#kefeExportState').textContent=success?'Ready to download':'Needs attention';
    exportProgressModal.querySelector('#kefeExportFootnote').textContent=message;
    exportProgressModal.querySelector('#kefeExportClose').hidden=false;
    setExportProgress(success?100:Math.max(1,parseInt(exportProgressValue.textContent,10)||1),success?'Export complete':'Export stopped');
  }
  function getExportAudioStream(){
    if(window.kefeAudioGraph){
      const stream=window.kefeAudioGraph.exportStream?.();
      if(stream)return stream;
      const graph=window.kefeAudioGraph.ensure();
      if(graph?.stream)return graph.stream;
    }
    if(exportTap)return exportTap.stream;
    const AC=window.AudioContext||window.webkitAudioContext;
    if(!AC)return null;
    try{
      const ac=new AC(),src=ac.createMediaElementSource(audio),dest=ac.createMediaStreamDestination();
      src.connect(ac.destination);src.connect(dest);
      exportTap={ac,stream:dest.stream};
      return exportTap.stream;
    }catch(error){console.warn('[KEFE export audio]',error);return null;}
  }
  // Touch-friendly preview transform for the visualiser. The same transform is
  // applied by the export compositor so the exported framing matches the preview.

  let visualiserZoom=1,visualiserPanX=0,visualiserPanY=0;
  const applyVisualiserPreviewTransform=()=>{
    const transform=`translate3d(${visualiserPanX}px,${visualiserPanY}px,0) scale(${visualiserZoom})`;
    [document.getElementById('kefeLatticeDriveCanvas'),...document.querySelectorAll('[data-reference-visualiser]'),...(window.kefeChroma?.canvases?.()||[])].forEach(el=>{if(el)el.style.transform=transform;});
  };
  if(previewStage){
    previewStage.style.touchAction='none';
    const syncLayoutScale=()=>{
      const target=document.querySelector('[data-layout-target]'),scale=document.querySelector('[data-layout-scale]');
      if(target&&scale)scale.value=String(Math.round(appleLayout[target.value].scale*100));
    };
    document.addEventListener('change',event=>{
      if(event.target.matches('[data-layout-target]'))syncLayoutScale();
    });
    document.addEventListener('input',event=>{
      const control=event.target;
      if(!control.matches('[data-layout-scale]'))return;
      const target=document.querySelector('[data-layout-target]')?.value||'lyrics';
      appleLayout[target].scale=Number(control.value)/100;
      saveAppleLayoutState();draw();
    });
    document.addEventListener('click',event=>{
      const control=event.target.closest('[data-layout-move],[data-layout-reset],[data-layout-nudge],[data-effect-default],[data-effect-default-clear]');
      if(!control)return;
      const hint=document.querySelector('[data-layout-hint]');
      if(control.matches('[data-layout-move]')){
        const enabled=control.getAttribute('aria-pressed')!=='true';
        control.setAttribute('aria-pressed',String(enabled));
        control.textContent=enabled?'Done moving':'Move layer';
        if(hint)hint.textContent=enabled?'Drag the selected layer in preview':'Preview gestures restored';
      }else if(control.matches('[data-layout-reset]')){
        const target=document.querySelector('[data-layout-target]')?.value||'lyrics';
        appleLayout[target]={x:0,y:0,scale:1};saveAppleLayoutState();syncLayoutScale();draw();
        if(hint)hint.textContent='Selected layer reset';
      }else if(control.matches('[data-layout-nudge]')){
        const [dx,dy]=(control.dataset.layoutNudge||'0,0').split(',').map(Number);
        const target=document.querySelector('[data-layout-target]')?.value||'lyrics',rect=canvas.getBoundingClientRect();
        if(appleLayout[target]&&(dx||dy)){appleLayout[target].x+=dx/Math.max(1,rect.width);appleLayout[target].y+=dy/Math.max(1,rect.height);saveAppleLayoutState();draw();}
      }else if(control.matches('[data-effect-default]')){
        if(hint)hint.textContent=saveCurrentEffectDefault()?'Locked: this look and behaviour will load whenever '+state.effect+' is selected.':'Could not save defaults in this browser.';
      }else if(control.matches('[data-effect-default-clear]')){
        if(hint)hint.textContent=clearCurrentEffectDefault()?'Saved default cleared for '+state.effect+'.':'Could not clear this effect’s default.';
      }
    });
    syncLayoutScale();
    document.addEventListener('kefe-layout-controls-ready',syncLayoutScale,{once:true});
    const pointers=new Map();let gestureStart=null,layoutDrag=null;
    const point=e=>({x:e.clientX,y:e.clientY});
    const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
    const midpoint=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
    previewStage.addEventListener('pointerdown',e=>{
      if(e.target.closest('button,input,select,textarea,[data-apple-layout-ui],#kefeFloatingToolbar'))return;
      const layoutMove=document.querySelector('[data-layout-move]');
      const layoutTarget=document.querySelector('[data-layout-target]');
      if(layoutMove?.getAttribute('aria-pressed')==='true'&&e.button===0){
        const rect=canvas.getBoundingClientRect(),target=layoutTarget?.value||'lyrics';
        layoutDrag={target,x:e.clientX,y:e.clientY,baseX:appleLayout[target].x,baseY:appleLayout[target].y,width:Math.max(1,rect.width),height:Math.max(1,rect.height)};
        previewStage.setPointerCapture(e.pointerId);e.preventDefault();return;
      }
      if(e.target.closest('button'))return;
      if(e.pointerType!=='touch'&&e.pointerType!=='pen')return;
      e.preventDefault();previewStage.setPointerCapture(e.pointerId);pointers.set(e.pointerId,point(e));
      if(pointers.size===1)gestureStart={mode:'pan',point:point(e),x:visualiserPanX,y:visualiserPanY};
      else if(pointers.size===2){const pts=[...pointers.values()];gestureStart={mode:'pinch',distance:Math.max(1,distance(pts[0],pts[1])),zoom:visualiserZoom,mid:midpoint(pts[0],pts[1]),x:visualiserPanX,y:visualiserPanY};}
    },{passive:false});
    previewStage.addEventListener('pointermove',e=>{
      if(layoutDrag){
        const target=layoutDrag.target;
        appleLayout[target].x=layoutDrag.baseX+(e.clientX-layoutDrag.x)/layoutDrag.width;
        appleLayout[target].y=layoutDrag.baseY+(e.clientY-layoutDrag.y)/layoutDrag.height;
        saveAppleLayoutState();draw();return;
      }
      if(!pointers.has(e.pointerId)||!gestureStart)return;
      e.preventDefault();pointers.set(e.pointerId,point(e));
      if(pointers.size>=2&&gestureStart.mode==='pinch'){
        const pts=[...pointers.values()],mid=midpoint(pts[0],pts[1]);
        visualiserZoom=Math.max(.25,Math.min(4,gestureStart.zoom*distance(pts[0],pts[1])/gestureStart.distance));
        visualiserPanX=gestureStart.x+(mid.x-gestureStart.mid.x);visualiserPanY=gestureStart.y+(mid.y-gestureStart.mid.y);
      }else if(pointers.size===1&&gestureStart.mode==='pan'){
        visualiserPanX=gestureStart.x+(e.clientX-gestureStart.point.x);visualiserPanY=gestureStart.y+(e.clientY-gestureStart.point.y);
      }
      applyVisualiserPreviewTransform();
    },{passive:false});
    const endGesture=e=>{if(layoutDrag){layoutDrag=null;return;}pointers.delete(e.pointerId);if(!pointers.size)gestureStart=null;else if(pointers.size===1){const [,p]=[...pointers.entries()][0];gestureStart={mode:'pan',point:p,x:visualiserPanX,y:visualiserPanY};}};
    previewStage.addEventListener('pointerup',endGesture);previewStage.addEventListener('pointercancel',endGesture);
    applyVisualiserPreviewTransform();
  }
  /* One lookup every consumer shares, so the preview and the export always agree on which
     visualiser layer is live. Returns the engine's own canvas plus how it must be composited. */
  function activeVisualiserLayer(){
    const reference=window.kefeReferenceMotion?.current?.();
    if(reference)return {canvas:reference.canvas(),blend:'source-over',isReady:()=>reference.isReady(),prepareFrame:t=>reference.prepareFrame(t),reset:()=>reference.resetAudio()};
    const lattice=window.kefeLatticeDrive;
    if(lattice?.getState?.().enabled)return {canvas:lattice.canvas(),blend:'source-over',isReady:()=>lattice.isReady()};
    const shader=window.kefeShaderVis?.current?.();
    if(shader)return {canvas:shader,blend:'source-over',isReady:()=>true};
    if(window.kefeChroma?.getState?.().enabled)return {canvas:window.kefeChroma.canvas?.()||document.getElementById('kefeChromaCanvas'),blend:'source-over',isReady:()=>window.kefeChroma?.isReady?.()===true};
    if(window.kefeSlowLight?.getState?.().enabled)return {canvas:document.getElementById('kefeSlowLightCanvas'),blend:'source-over',isReady:()=>window.kefeSlowLight?.isReady?.()!==false};
    if(window.kefeFlutedGlassActive&&window.kefeFlutedGlassEnabled!==false)return {canvas:document.getElementById('kefeFlutedGlassCanvas'),blend:'source-over',isReady:()=>window.kefeFlutedGlassExport?.isReady?.()!==false};
    if(window.kefeLiquidGlassActive&&window.kefeLiquidGlassEnabled!==false)return {canvas:document.getElementById('kefeLiquidGlassCanvas'),blend:'source-over',isReady:()=>window.kefeLiquidGlassExport?.isReady?.()!==false};
    if(window.kefeGradientLayer?.state?.().on)return {canvas:document.getElementById('kefeFluidInkCanvas'),blend:window.kefeBackground?window.kefeBackground.blend():'source-over',isReady:()=>true};
    return null;
  }
  document.getElementById('exportButton').addEventListener('click',async()=>{
    const status=document.getElementById('exportStatus'),button=document.getElementById('exportButton');
    if(exporting)return;
    const activeLayer=activeVisualiserLayer(),visualiserCanvas=activeLayer?activeLayer.canvas:null,visualiserBlend=activeLayer?activeLayer.blend:'source-over';
    const engine=window.kefeExportEngine;
    if(engine&&!engine.mediabunnyReady&&!engine.mediabunnyError){
      status.textContent='Preparing export engine…';
      await new Promise(resolve=>{
        let timer;
        const finish=()=>{clearTimeout(timer);window.removeEventListener('kefe-export-engine-ready',finish);window.removeEventListener('kefe-export-engine-error',finish);resolve();};
        window.addEventListener('kefe-export-engine-ready',finish,{once:true});
        window.addEventListener('kefe-export-engine-error',finish,{once:true});
        timer=setTimeout(finish,15000);
      });
    }
    const engineOk=!!(engine&&engine.mediabunnyReady&&typeof engine.supported==='function'&&engine.supported());
    const legacyOk=!!(window.MediaRecorder&&HTMLCanvasElement.prototype.captureStream);
    if(!engineOk&&!legacyOk){status.textContent='Video export is not supported by this browser.';return;}
    /* A visualiser is optional: lyrics over a background image/video and audio export fine without one. */
    if(activeLayer?.isReady&&!activeLayer.isReady()){status.textContent='The selected visualiser could not start graphics. Retry or switch visualisers before exporting.';return;}
    if(!audio.src||!Number.isFinite(audio.duration)||audio.duration<=0){status.textContent='Upload a playable audio track first.';return;}
    if(window.kefeResilience&&titleArtImage&&!window.kefeResilience.isImageCorsSafe(titleArtImage)){
      status.textContent='Remote album artwork blocks video capture. Upload a local cover image or switch cover artwork before exporting.';
      window.kefeAlert?.(status.textContent,{variant:'warning',title:'Artwork blocks video export'});
      return;
    }
    const wantMp4=(document.getElementById('exportFormat')?.value||'webm')==='mp4';
    const isIOS=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
    const requestedRes=Number(document.getElementById('exportResolution').value)||720;
    const aspect=previewAspectRatio||'16:9';
    const exportFps=60;
    /* Optional clip (Quick reel): render only [start, start+length] of the track. Plain exports leave window.kefeExportClip unset. */
    const clipReq=window.kefeExportClip;
    const clip=clipReq&&Number(clipReq.length)>0?(()=>{const start=Math.max(0,Math.min(Number(clipReq.start)||0,audio.duration-1));return {start,length:Math.max(1,Math.min(Number(clipReq.length),audio.duration-start))};})():null;
    const clipEnd=clip?clip.start+clip.length:audio.duration;
    let exportOk=false;
    const even=n=>Math.round(n/2)*2;
    const dimsForRes=r=>{const long=even(r*16/9);return aspect==='9:16'?[r,long]:aspect==='1:1'?[r,r]:[long,r];};
    const prev={w:canvas.width,h:canvas.height,time:state.time};
    const compositeCanvas=document.createElement('canvas');
    const compositeCtx=compositeCanvas.getContext('2d');
    if(!compositeCtx){status.textContent='Could not initialise the export canvas.';return;}
    const exportAbort=new AbortController();
    const checkExportCancelled=()=>{if(exportAbort.signal.aborted)throw new DOMException('Export cancelled','AbortError');};
    exporting=true;window.kefeAppleCanvasExport=true;button.disabled=true;
    let wakeLock=null;
    try{navigator.wakeLock?.request?.('screen').then(l=>{wakeLock=l;if(!exporting)l.release().catch(()=>{});}).catch(()=>{});}catch(_){}
    const initialDims=dimsForRes(requestedRes);
    const projectTitle=songTitle.value.trim()||'Untitled project',projectArtist=songArtist.value.trim()||'Unknown artist';
    const lyricsNote=!state.lines.length?'No timed lyrics loaded — exporting visualiser and title card. Keep this tab open until complete.':'Keep this tab open. The download will start automatically when rendering finishes.';
    openExportProgress({title:projectTitle,artist:projectArtist,format:wantMp4?'mp4':'webm',resolution:initialDims[0]+' × '+initialDims[1]+' px',aspect,duration:fmt(clip?clip.length:audio.duration),fps:exportFps,onCancel:()=>exportAbort.abort(),note:lyricsNote});

    /* The preview shows visualiser canvases through CSS (opacity, blend mode). The export must apply the same
       values or the background video and artwork underneath would be covered by an opaque visualiser. */
    const layerStyle=el=>{
      try{
        const cs=getComputedStyle(el),o=parseFloat(cs.opacity),mb=cs.mixBlendMode;
        return {alpha:Number.isFinite(o)?Math.max(0,Math.min(1,o)):1,blend:mb&&mb!=='normal'?mb:null};
      }catch(_){return {alpha:1,blend:null};}
    };
    /* One compositor shared by every export path: background (image/gradient/uploaded video), visualiser,
       gradient layer, background dimming, then lyrics and title card on top. */
    function makeCompositor(dims){
      compositeCanvas.width=dims[0];compositeCanvas.height=dims[1];
      const ls=visualiserCanvas?layerStyle(visualiserCanvas):{alpha:1,blend:null};
      const blend=visualiserBlend!=='source-over'?visualiserBlend:(ls.blend||'source-over');
      return ()=>{
        compositeCtx.fillStyle='#000';compositeCtx.fillRect(0,0,dims[0],dims[1]);
        if(window.kefeBackground)window.kefeBackground.paint(compositeCtx,dims[0],dims[1],state.time);
        if(visualiserCanvas&&visualiserCanvas.width>1&&visualiserCanvas.height>1){
          const vw=visualiserCanvas.width,vh=visualiserCanvas.height;
          const k=Math.max(dims[0]/vw,dims[1]/vh),dw=vw*k,dh=vh*k,stageRect=previewStage?.getBoundingClientRect(),sx=stageRect?.width?dims[0]/stageRect.width:1,sy=stageRect?.height?dims[1]/stageRect.height:1;
          compositeCtx.save();compositeCtx.globalAlpha=ls.alpha;compositeCtx.globalCompositeOperation=blend;compositeCtx.translate(dims[0]/2+visualiserPanX*sx,dims[1]/2+visualiserPanY*sy);compositeCtx.scale(visualiserZoom,visualiserZoom);compositeCtx.drawImage(visualiserCanvas,-dw/2,-dh/2,dw,dh);compositeCtx.restore();
        }
        /* Fluid Ink is already composited from its own canvas above; repainting it here would double it up. */
        const fluidInkComposited=!!(visualiserCanvas&&visualiserCanvas.id==='kefeFluidInkCanvas');
        if(window.kefeGradientLayer&&!fluidInkComposited)window.kefeGradientLayer.paint(compositeCtx,dims[0],dims[1],state.time);
        if(window.kefeAudioOverlay)window.kefeAudioOverlay.paint(compositeCtx,dims[0],dims[1]);
        if(window.kefeBackground)window.kefeBackground.paintTransparency(compositeCtx,dims[0],dims[1]);
        compositeCtx.drawImage(canvas,0,0,dims[0],dims[1]);
      };
    }

    /* Primary path: deterministic offline render. Frame i is built for media time i/fps (lyrics, background video,
       visualiser and the spectrum it reacts to), encoded with WebCodecs and muxed with the decoded audio, so picture
       and sound are locked together and the result does not depend on how fast this machine is. */
    async function runEngine(res,signal,decoded){
      const dims=dimsForRes(res),frame=makeCompositor(dims),rl=window.kefeResilience,bg=window.kefeBackground;
      const isFluid=!!visualiserCanvas&&visualiserCanvas.id==='kefeFluidInkCanvas';
      const usesProjectVideo=!!visualiserCanvas&&(visualiserCanvas.id==='kefeFlutedGlassCanvas'||visualiserCanvas.id==='kefeLiquidGlassCanvas')&&video&&video.src;
      const fluidScale=Math.min(1,1920/Math.max(dims[0],dims[1])),fluidW=Math.max(2,Math.round(dims[0]*fluidScale)),fluidH=Math.max(2,Math.round(dims[1]*fluidScale));
      const channelData=[];
      for(let c=0;c<Math.min(2,decoded.numberOfChannels);c++)channelData.push(decoded.getChannelData(c));
      let spectrum=null,virtualBase=performance.now(),planFps=exportFps,stepErrors=0;
      const total=clip?clip.length:decoded.duration;
      rl?.beginOffline();
      activeLayer?.reset?.();
      try{
        setExportProgress(1,'Preparing background');
        if(bg?.offlinePrepare)await bg.offlinePrepare();
        if(usesProjectVideo)try{video.pause();}catch(_){}
        if(isFluid)window.kefeFluidInk?.reset?.();
        canvas.width=dims[0];canvas.height=dims[1];
        const result=await engine.run({
          slowGuard:legacyOk,format:wantMp4?'mp4':'webm',width:dims[0],height:dims[1],fps:exportFps,audioBuffer:decoded,signal,start:clip?clip.start:0,length:clip?clip.length:0,
          onPlan:plan=>{
            planFps=plan.fps;
            spectrum=engine.createSpectrum(channelData,decoded.sampleRate,{fftSize:window.kefeAudioGraph?.fftSize?.()||2048,fps:plan.fps});
            window.kefeAudioGraph?.setOfflineSource?.(spectrum);
            virtualBase=performance.now();
            if(exportProgressUsesShadcn)window.kefeExportDialog.audio(true);
            else if(exportProgressModal)exportProgressModal.querySelector('#kefeExportAudio').textContent='Audio track included';
          },
          onProgress:(f,text)=>{
            const p=Math.max(1,Math.min(99,Math.round(f*100)));
            if(text==='Checking encoder support')renderEtaStart=0;
            if(text==='Rendering video'&&!renderEtaStart)renderEtaStart=performance.now();
            const renderFrac=Math.max(0,Math.min(1,(f-0.01)/0.93));
            status.textContent='Exporting '+p+'% — keep this tab open…';
            setExportProgress(p,text==='Rendering video'?'Rendering video · '+fmt(f*total)+' of '+fmt(total)+etaText(renderEtaStart,renderFrac):(text==='Finalising video'?'Finalising video · a few seconds':text));
          },
          renderFrame:async(t,i)=>{
            if(activeLayer?.isReady&&!activeLayer.isReady())throw new Error('The visualiser graphics stopped during export.');
            state.time=t;
            if(canvas.width!==dims[0]||canvas.height!==dims[1]){canvas.width=dims[0];canvas.height=dims[1];}
            if(i===0&&rl&&!isFluid){try{rl.stepRenderLoops(virtualBase-1000/planFps);}catch(_){}}
            spectrum.update(t);
            if(activeLayer?.prepareFrame)await activeLayer.prepareFrame(t);
            if(bg?.offlineFrame)await bg.offlineFrame(t);
            if(usesProjectVideo)await engine.seekVideo(video,t);
            if(isFluid){
              window.kefeGradientLayer.render(null,fluidW,fluidH,t);
            }else if(rl){
              try{rl.stepRenderLoops(virtualBase+t*1000);stepErrors=0;}
              catch(error){if(++stepErrors>30)throw error;}
            }
            draw();
            frame();
            return compositeCanvas;
          }
        });
        result.dims=dims;
        result.bgMotion=bg?.offlineMotionReport?.()||null;
        return result;
      }finally{
        window.kefeAudioGraph?.setOfflineSource?.(null);
        rl?.endOffline();
        bg?.offlineEnd?.();
        if(usesProjectVideo)engine.resetSeek?.(video);
      }
    }

    /* Last resort only (no WebCodecs, or every offline attempt failed): record the live preview in real time. */
    async function runRealtime(res,signal,decoded){
      const webmTypes=['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'];
      const mp4Types=['video/mp4;codecs=avc1.640028,mp4a.40.2','video/mp4;codecs=avc1,mp4a.40.2','video/mp4;codecs=h264,aac','video/mp4'];
      const mime=(isIOS||wantMp4?[...mp4Types,...webmTypes]:[...webmTypes,...mp4Types]).find(m=>MediaRecorder.isTypeSupported(m));
      if(!mime)throw new Error('No supported video format in this browser.');
      const ext=mime.startsWith('video/mp4')?'mp4':'webm';
      const dims=dimsForRes(res);
      const compositeFrame=makeCompositor(dims),bg=window.kefeBackground;
      let recorder=null,ticker=null,frameTicker=null,stream=null,bufferTap=null;
      const ownedTracks=[];
      let stopPlaybackWait=null;
      try{
        if(signal.aborted)throw new DOMException('Export cancelled','AbortError');
        audio.pause();
        canvas.width=dims[0];canvas.height=dims[1];
        try{audio.currentTime=clip?clip.start:0;}catch(error){console.warn('[KEFE export seek]',error);}
        if(signal.aborted)throw new DOMException('Export cancelled','AbortError');
        state.time=clip?clip.start:0;range.value=state.time;updateTime();draw();
        if(visualiserCanvas&&visualiserCanvas.id==='kefeFluidInkCanvas'&&visualiserCanvas.width<2)window.kefeGradientLayer?.render?.(null,dims[0],dims[1],0);
        /* Record the decoded track itself, not whatever the playing <audio> element happens to route through the
           browser's audio graph (that tap goes silent on Safari/iOS and whenever the context is suspended). */
        if(decoded){
          try{
            const AC=window.AudioContext||window.webkitAudioContext,ac=new AC(),dest=ac.createMediaStreamDestination();
            bufferTap={ac,dest,src:null,start:()=>{const src=ac.createBufferSource();src.buffer=decoded;src.connect(dest);src.start(0,clip?clip.start:0,clip?clip.length:undefined);bufferTap.src=src;}};
          }catch(_){bufferTap=null;}
        }
        const audioStream=bufferTap?bufferTap.dest.stream:getExportAudioStream();
        const tapCtx=bufferTap?bufferTap.ac:(window.kefeAudioGraph?.context()||exportTap?.ac);
        const audioResume=tapCtx&&tapCtx.state==='suspended'?tapCtx.resume():Promise.resolve();
        compositeFrame();
        bg?.beginMotionCheck?.();
        stream=compositeCanvas.captureStream(exportFps);
        stream.getTracks().forEach(t=>ownedTracks.push(t));
        let syncTick=0;
        frameTicker=setInterval(()=>{if(signal.aborted)return;compositeFrame();bg?.sampleMotion?.(audio.currentTime);if(++syncTick%Math.max(1,Math.round(exportFps/2))===0)bg?.sync?.();},1000/exportFps);
        const audioTracks=audioStream?.getAudioTracks()||[];
        if(!audioTracks.length)throw new Error('KEFE could not capture an audio track on this device. Resume audio playback and retry; no silent video will be exported.');
        audioTracks.forEach(t=>{
          const track=typeof t.clone==='function'?t.clone():t;
          if(track!==t)ownedTracks.push(track);
          stream.addTrack(track);
        });
        if(exportProgressUsesShadcn)window.kefeExportDialog.audio(audioTracks.length>0);
        else if(exportProgressModal)exportProgressModal.querySelector('#kefeExportAudio').textContent=audioTracks.length?'Audio track included':'Video only';
        const chunks=[];
        recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:res>=2160?45000000:res>=1440?28000000:res>=1080?16000000:8000000});
        recorder.ondataavailable=e=>{if(e.data&&e.data.size)chunks.push(e.data);};
        const stopped=new Promise((resolve,reject)=>{
          recorder.onstop=resolve;
          recorder.onerror=e=>reject(e?.error||new Error('MediaRecorder failed while encoding video'));
        });
        const playbackDone=new Promise((resolve,reject)=>{
          let settled=false;
          let lastTime=audio.currentTime,lastAdvance=performance.now();
          const cleanup=()=>{
            audio.removeEventListener('ended',onEnded);
            audio.removeEventListener('error',onAudioError);
            signal.removeEventListener('abort',onAbort);
            if(ticker){clearInterval(ticker);ticker=null;}
          };
          stopPlaybackWait=()=>{if(settled)return;settled=true;cleanup();};
          const onEnded=()=>{if(settled)return;settled=true;cleanup();resolve();};
          const onAudioError=()=>{if(settled)return;settled=true;cleanup();reject(new Error('Audio playback failed during export.'));};
          const onAbort=()=>{if(settled)return;settled=true;cleanup();reject(new DOMException('Export cancelled','AbortError'));};
          audio.addEventListener('ended',onEnded,{once:true});
          audio.addEventListener('error',onAudioError,{once:true});
          signal.addEventListener('abort',onAbort,{once:true});
          ticker=setInterval(()=>{
            if(settled)return;
            const now=performance.now();
            if(Math.abs(audio.currentTime-lastTime)>0.001){lastTime=audio.currentTime;lastAdvance=now;}
            else if(now-lastAdvance>15000){settled=true;cleanup();reject(new Error('Playback stalled during export.'));return;}
            if(clip&&audio.currentTime>=clipEnd-0.02){settled=true;cleanup();try{audio.pause();}catch(_){}resolve();return;}
            const spanLen=clip?clip.length:audio.duration,rel=audio.currentTime-(clip?clip.start:0);
            const p=Math.max(1,Math.min(99,Math.round(rel/Math.max(0.01,spanLen)*100)));
            status.textContent='Exporting '+p+'% — keep this tab open…';
            setExportProgress(p,'Rendering video (compatibility mode) · '+fmt(rel)+' of '+fmt(spanLen)+(spanLen-rel>=5?' · '+leftText(spanLen-rel)+' left':''));
          },250);
        });
        recorder.start(1000);
        await audioResume;
        bufferTap?.start();
        await audio.play();
        await playbackDone;
        if(frameTicker){clearInterval(frameTicker);frameTicker=null;}
        compositeFrame();
        await new Promise(r=>setTimeout(r,300));
        if(recorder.state==='recording')recorder.stop();
        await stopped;
        if(signal.aborted)throw new DOMException('Export cancelled','AbortError');
        if(!chunks.length)throw new Error('The video encoder produced an empty file.');
        return {blob:new Blob(chunks,{type:mime}),dims,ext,notes:[],bgMotion:bg?.offlineMotionReport?.()||null,audioVerified:audioTracks.length>0,audioSeconds:clip?clip.length:audio.duration,duration:clip?clip.length:audio.duration};
      }finally{
        if(stopPlaybackWait)stopPlaybackWait();
        if(ticker){clearInterval(ticker);ticker=null;}
        if(frameTicker){clearInterval(frameTicker);frameTicker=null;}
        try{if(recorder&&recorder.state==='recording')recorder.stop();}catch(_){}
        ownedTracks.forEach(t=>{try{t.stop();}catch(_){}});
        try{bufferTap?.src?.stop();bufferTap?.ac?.close();}catch(_){}
      }
    }

    try{
      if(!isIOS||engineOk){
        if(window.KEFE_TYPE?.ready){try{await window.KEFE_TYPE.ready;}catch(_){} }
        if(document.fonts?.load){try{await Promise.all([document.fonts.load('700 48px "Inter Tight"'),document.fonts.load('600 48px "Inter Tight"')]);}catch(_){} }
        if(document.fonts?.ready){try{await document.fonts.ready;}catch(_){} }
      }
      let result=null,engineError=null,decoded=null,slowErr=null;
      const notes=[];
      if(engine&&typeof engine.decodeAudio==='function'){
        try{
          setExportProgress(1,'Reading audio');
          decoded=await engine.decodeAudio(audio.currentSrc||audio.src,{signal:exportAbort.signal});
        }catch(error){
          if(error?.name==='AbortError')throw error;
          engineError=error;console.warn('[KEFE export audio decode]',error);
        }
      }
      if(engineOk){
        if(decoded){
          const ladder=[requestedRes,...[2160,1440,1080,720,540].filter(r=>r<requestedRes)].slice(0,4);
          for(const res of ladder){
            try{
              result=await runEngine(res,exportAbort.signal,decoded);
              if(res!==requestedRes)notes.push('Exported at '+res+'p because '+requestedRes+'p could not be encoded on this device.');
              break;
            }catch(error){
              if(error?.name==='AbortError')throw error;
              engineError=error;console.warn('[KEFE export attempt failed]',res,error);
              if(error?.kind==='audio-unsupported'||error?.kind==='slow'){slowErr=error;break;}
              setExportProgress(1,'Retrying at a lower resolution…');
            }
          }
        }
      }
      if(!result){
        if(!legacyOk)throw engineError||new Error('Video export is not supported by this browser.');
        if(slowErr)notes.push('The precise renderer was too slow on this device (it projected '+Math.max(1,Math.round(slowErr.projectedSeconds/60))+' min), so the real-time recorder was used instead.');else if(engineOk)notes.push('The precise renderer was unavailable on this device, so the compatibility recorder was used. Keep the tab in front for best results.');
        setExportProgress(1,slowErr?'Rendering is too slow here. Switching to real-time recording · takes about the video length':'Starting compatibility recorder');
        try{
          result=await runRealtime(requestedRes,exportAbort.signal,decoded);
        }catch(primaryErr){
          if(isIOS||primaryErr?.name==='AbortError'||requestedRes<=720)throw primaryErr;
          console.warn('[KEFE export retrying at 720p]',primaryErr);
          setExportProgress(1,'Retrying at 720p…');
          result=await runRealtime(720,exportAbort.signal,decoded);
          notes.push('Exported at 720p after a higher-resolution encoder failure.');
        }
      }
      /* Look inside the finished file before handing it over: silent audio or a frozen background video is caught
         here, re-rendered once on the other path, and otherwise flagged loudly instead of discovered later. */
      const bgMoving=!!(window.kefeBackground?.mode?.()==='video'&&window.kefeBackground?.video?.());
      let sourcePeak=0;
      if(decoded){const cd=decoded.getChannelData(0);for(let i=0;i<cd.length;i+=97){const v=Math.abs(cd[i]);if(v>sourcePeak)sourcePeak=v;}}
      const inspect=async r=>{
        checkExportCancelled();
        const problems=[],soft=[],want=clip?clip.length:audio.duration;
        if(typeof engine?.inspectOutput!=='function')return {problems:['KEFE could not verify the exported file.'],soft};
        setExportProgress(97,'Checking the video for problems · up to 20 s');
        const checkStart=performance.now();
        try{
          const info=await engine.inspectOutput(r.blob,{signal:exportAbort.signal,sourcePeak,expectMotion:bgMoving,expectSeconds:want,budgetMs:20000,onProgress:(f,text)=>{
            const left=Math.max(0,20-(performance.now()-checkStart)/1000);
            setExportProgress(97+Math.round(f*2),text+(f>=0.35?etaText(checkStart,f):' · up to '+Math.ceil(left/5)*5+' s'));
          }});
          checkExportCancelled();
          if(info.skipped&&!(bgMoving&&r.bgMotion?.checked>=2&&r.bgMotion?.motion==='ok'))problems.push('the final picture check ran out of time');
          const tol=Math.max(r.fps?0.1:0.35,want*0.01);
          const videoDuration=Number.isFinite(info.duration)?info.duration:(r.durationVerified?r.verifiedDuration:(Number.isFinite(r.duration)?r.duration:(Number.isFinite(r.audioSeconds)?r.audioSeconds:null)));
          if(!Number.isFinite(videoDuration))problems.push('the exported video duration could not be verified');
          else if(Math.abs(videoDuration-want)>tol)problems.push('the video is '+videoDuration.toFixed(1)+' s but should be '+want.toFixed(1)+' s');
          if(info.audio==='silent')problems.push('the exported audio is silent');
          else if(info.audio==='missing')problems.push('the exported audio track is missing');
          else if(info.audio!=='ok'&&!r.audioVerified)problems.push('the exported audio could not be verified');
          const audioDuration=info.audioSeconds!=null?info.audioSeconds:(r.audioVerified?r.audioSeconds:null);
          if(audioDuration==null)problems.push('the exported audio duration could not be verified');
          else if(Math.abs(audioDuration-want)>tol)problems.push('the audio is '+audioDuration.toFixed(1)+' s but should be '+want.toFixed(1)+' s');
          if(bgMoving){
            const bm=r.bgMotion;
            const sourceMotionVerified=!!(bm&&bm.checked>=2&&bm.motion==='ok');
            if(info.motion==='frozen')problems.push('the exported picture is frozen');
            else if(info.motion==='stalled')problems.push('the exported picture contains a prolonged freeze');
            else if(info.motion!=='ok'&&!sourceMotionVerified)problems.push('the exported picture motion could not be verified');
            if(!bm||bm.checked<2)problems.push('the uploaded background video motion could not be independently verified');
            else if(bm.motion==='frozen')problems.push('the uploaded background video is frozen');
            else if(bm.motion==='stalled'&&bm.frozenRanges?.length){
              const fmt=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
              problems.push('the uploaded background video stopped changing between '+bm.frozenRanges.slice(0,3).map(r=>fmt(r[0])+' and '+fmt(r[1])).join(', '));
            }else if(bm.motion!=='ok')problems.push('the uploaded background video motion could not be verified');
          }
          const bs=r.bgStats;
          if(bs&&bs.unresolved>0)problems.push('the browser video decoder could not produce '+bs.unresolved+' requested background frames');
          else if(bs&&bs.checked&&bs.stale/bs.checked>0.02)soft.push('the browser corrected '+bs.stale+' stale background frames');
          return {problems,soft,info};
        }catch(error){
          if(error?.name==='AbortError')throw error;
          return {problems:['the exported file could not be fully verified: '+(error?.message||'unknown verification error')],soft};
        }
      };
      let check=await inspect(result);
      const sourceBackgroundFailure=check.problems.some(problem=>/uploaded background video (is frozen|stopped changing)/i.test(problem));
      if(check.problems.length&&result.fps&&legacyOk&&!sourceBackgroundFailure){
        const first=check.problems.join(' and ');
        setExportProgress(1,'Problem found ('+first+'). Re-rendering with the compatibility recorder');
        try{
          const alt=await runRealtime(requestedRes,exportAbort.signal,decoded),altCheck=await inspect(alt);
          if(altCheck.problems.length<check.problems.length||(!altCheck.problems.length)){
            result=alt;check=altCheck;notes.push('The first render had a problem ('+first+'), so it was re-rendered with the compatibility recorder.');
          }
        }catch(error){if(error?.name==='AbortError')throw error;console.warn('[KEFE export re-render]',error);}
      }
      if(check.soft?.length)notes.push('⚠ Background recovery: '+check.soft.join('; ')+'.');
      if(check.problems.length)throw new Error('Export verification failed: '+check.problems.join('; ')+'. The file was not delivered.');
      checkExportCancelled();
      const {blob,dims,ext}=result;
      (result.notes||[]).forEach(n=>notes.push(n));
      const formatNote=wantMp4&&ext!=='mp4'?' MP4 is not supported by this browser, so this is WebM.':'';
      const extra=formatNote+(notes.length?' '+notes.join(' '):'');
      const url=URL.createObjectURL(blob);
      if(lastExportObjectUrl)URL.revokeObjectURL(lastExportObjectUrl);
      lastExportObjectUrl=url;
      const name=[songArtist.value,songTitle.value].map(v=>v.trim()).filter(Boolean).join(' - ').replace(/[\\/:*?"<>|]+/g,'')||'kefe-visualiser';
      const filename=name+(clip?' - reel '+Math.round(clip.length)+'s':'')+'.'+ext;
      exportOk=true;
      const detail=result.fps?' · '+result.fps+' fps · '+result.video+' + '+result.audio:'';
      status.textContent='Export complete ('+dims[0]+'×'+dims[1]+' '+ext.toUpperCase()+detail+').'+extra;
      if(isIOS){
        finishExportProgress(true,'Your video is ready. Tap Save video below to save it to Files.'+extra,{url,filename});
      }else{
        const a=document.createElement('a');
        a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();
        setTimeout(()=>{if(lastExportObjectUrl===url){URL.revokeObjectURL(url);lastExportObjectUrl='';}},10000);
        finishExportProgress(true,'Your video has been rendered and the download has started.'+extra);
      }
    }catch(error){
      if(error?.name==='AbortError'){
        status.textContent='Export cancelled.';
        finishExportProgress(false,'Export cancelled.');
      }else{
        console.warn('[KEFE export]',error);
        status.textContent='Export failed: '+(error?.message||'unknown error');
        finishExportProgress(false,'Export failed: '+(error?.message||'unknown error')+'. Close this panel and try again.');
      }
    }finally{
      canvas.width=prev.w;canvas.height=prev.h;
      exporting=false;window.kefeAppleCanvasExport=false;button.disabled=false;
      window.dispatchEvent(new CustomEvent('kefe-export-finished',{detail:{ok:exportOk,clip}}));
      try{wakeLock?.release?.().catch(()=>{});}catch(_){}
      audio.pause();state.time=prev.time;range.value=prev.time;audio.currentTime=prev.time;updateTime();draw();
    }
  });
  function fmt(v){v=Math.max(0,Number(v)||0);return Math.floor(v/60)+':'+String(Math.floor(v%60)).padStart(2,'0')}
  function updateTime(){
    timeNow.textContent=fmt(state.time);timeEnd.textContent=fmt(Number(range.max)||30);
    const p=(state.time/(Number(range.max)||30))*100;
    range.style.setProperty('--progress',p+'%');playhead.style.left=p+'%';window.kefeTimebarUpdate?.();
  }

  /* Timeline bar: the range remains the seek state source. Its shadcn Slider
     bridge supplies pointer and keyboard interaction; these labels and hover
     hints also work as a native-range fallback if the bridge cannot load. */
  (function initTimebar(){
    const host=document.getElementById('waveform'),input=document.getElementById('kefeTime');
    if(!host||!input)return;
    const fill=document.createElement('span');fill.className='kefe-timebar__fill';fill.setAttribute('aria-hidden','true');
    const tip=document.createElement('span');tip.className='kefe-timebar__tip';tip.setAttribute('aria-hidden','true');tip.hidden=true;
    host.prepend(fill);host.append(tip);
    const max=()=>Math.max(.01,Number(input.max)||30);
    function paint(){
      const p=Math.min(100,Math.max(0,(Number(input.value)||0)/max()*100));
      host.style.setProperty('--progress',p+'%');
      input.setAttribute('aria-valuetext',fmt(input.value)+' of '+fmt(max()));
    }
    window.kefeTimebarUpdate=paint;
    input.addEventListener('input',paint);
    host.addEventListener('pointermove',e=>{
      const r=host.getBoundingClientRect(),x=Math.min(Math.max(e.clientX-r.left,0),r.width);
      tip.textContent=fmt(x/Math.max(1,r.width)*max());tip.style.left=x+'px';tip.hidden=false;
    });
    host.addEventListener('pointerleave',()=>{tip.hidden=true;});
    const scrub=on=>()=>host.classList.toggle('is-scrubbing',on);
    host.addEventListener('pointerdown',scrub(true));
    ['pointerup','pointercancel','focusout'].forEach(t=>host.addEventListener(t,scrub(false)));
    paint();
  })();

  function applySettingsDefaults(){
    const S=window.kefeSettings;if(!S)return;
    const res=document.getElementById('exportResolution');if(res)res.value=String(S.get('exportResolution'));
    const asp=document.getElementById('kefeAspect');
    if(asp&&asp.value!==S.get('aspect')){asp.value=S.get('aspect');asp.dispatchEvent(new Event('change'));}
  }
  if(window.kefeSettings)window.kefeSettings.onChange(key=>{
    if(key==='exportResolution'||key==='aspect')applySettingsDefaults();else draw();
  });
  /* Public surface for the lyric studio (timing editor, downloads) and the style layer. */
  window.kefeLyrics={
    lines:()=>state.lines,
    set(lines,source,rawText){
      const model=window.kefeLyricModel;
      const dur=Number(audio.duration);
      const next=model?model.finalize(lines,{duration:Number.isFinite(dur)&&dur>0?dur:undefined}):lines;
      state.lines=next;
      state.appleLines=next.map(line=>({...line,end:Number.isFinite(line.endTime)?line.endTime:line.time+3}));
      lyricsInput.value=typeof rawText==='string'?rawText:(model?model.toLrc(next,{words:true}):next.map(line=>fmtLrc(line.time)+' '+line.text).join('\n'));
      previewStage.classList.toggle('is-empty',!(audio.currentSrc||audio.src||video.currentSrc||video.src)&&next.length===0);
       window.dispatchEvent(new CustomEvent('kefe-lyrics-changed',{detail:{source:source||'api'}}));
      draw();
    },
    seek(time){
      const t=Math.max(0,Math.min(Number(time)||0,Number.isFinite(audio.duration)?audio.duration:Infinity));
      state.time=t;range.value=t;
      if(audio.src)audio.currentTime=t;
      if(video.src)video.currentTime=t;
      updateTime();draw();
    },
    redraw:()=>draw()
  };
  canvas.width=1920;canvas.height=1080;parseLyrics();setEffect('apple');updateTitleCard();updateTime();updatePlayButton();fitPreviewStage();ensureLyricsTools();applySettingsDefaults();
})();
