/* KEFE Film Analog — shared 24 fps projection noise.
   Single source of truth for the analog-film math used by the Film Grain lyric effect
   (app/effects/lyric-filmgrain.js) and the film-grain overlay (app/ui/film-grain.js).
   Everything here is deterministic: frame-quantised seeds via hash(), no Math.random,
   so offline renders and exports replay identically. */
(function (root) {
  'use strict';

  var clamp = function (value, min, max) {
    min = min == null ? 0 : min; max = max == null ? 1 : max;
    return Math.max(min, Math.min(max, Number(value) || 0));
  };
  var hash = function (value) {
    var n = Math.sin(value * 12.9898 + 78.233) * 43758.5453;
    return n - Math.floor(n);
  };
  function frameSeed(time, tag) {
    var frame = Math.floor((Number(time) || 0) * 24);
    return { frame: frame, seedBase: frame * 97.13 + (tag || 0) };
  }
  function rgbOf(hex) {
    var value = String(hex || '#fff8e8').replace('#', '');
    if (!/^[0-9a-f]{6}$/i.test(value)) value = 'fff8e8';
    return [parseInt(value.slice(0, 2), 16), parseInt(value.slice(2, 4), 16), parseInt(value.slice(4, 6), 16)];
  }
  function rgba(rgb, alpha) {
    return 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + clamp(alpha).toFixed(4) + ')';
  }

  /* ------------------------------------------------ flicker ------------------------------------------------ */
  /* Quantised luminance flicker: soft dark dips every few frames plus rare white pops. */
  function paintFlicker(ctx, w, h, seedBase, amount) {
    var flicker = clamp(amount);
    if (flicker <= .01) return false;
    var pulse = hash(seedBase + 1.7);
    var dip = Math.pow(pulse, 2.3) * flicker;
    if (dip > .02) {
      ctx.fillStyle = 'rgba(0,0,0,' + (dip * .23).toFixed(4) + ')';
      ctx.fillRect(0, 0, w, h);
    }
    if (hash(seedBase + 8.31) > .95) {
      ctx.fillStyle = 'rgba(255,246,220,' + (.025 + flicker * .07).toFixed(4) + ')';
      ctx.fillRect(0, 0, w, h);
    }
    return true;
  }

  /* ------------------------------------------------ scratches ---------------------------------------------- */
  /* Vertical gate scratches ride the 24 fps grid; each is slightly translucent and wavy. */
  function paintScratches(ctx, w, h, seedBase, amount) {
    var scratches = clamp(amount);
    if (scratches <= .01) return false;
    var unit = Math.min(w, h);
    var count = Math.round(scratches * 7);
    for (var i = 0; i < count; i++) {
      var x = hash(seedBase + i * 17.73 + 3.1) * w;
      var local = .18 + hash(seedBase + i * 9.11 + 5.4) * .82;
      var alpha = (.018 + hash(seedBase + i * 5.27 + 7.8) * .088) * scratches * local;
      ctx.strokeStyle = hash(seedBase + i * 13.7) > .34
        ? 'rgba(236,233,218,' + alpha.toFixed(4) + ')'
        : 'rgba(0,0,0,' + (alpha * 1.65).toFixed(4) + ')';
      ctx.lineWidth = Math.max(.45, (hash(seedBase + i * 3.31 + 11.2) > .86 ? 1.8 : .8) * (unit / 720));
      ctx.beginPath();
      ctx.moveTo(x + Math.sin(i + seedBase) * unit * .002, -h * .02);
      ctx.lineTo(x + Math.sin(i * 2.3 + seedBase) * unit * .006, h * 1.02);
      ctx.stroke();
    }
    return true;
  }

  /* ------------------------------------------------ dust -------------------------------------------------- */
  /* Dust specks, fibres and the rare curled hair crossing the gate. */
  function paintDust(ctx, w, h, seedBase, amount, lightHex) {
    var scratches = clamp(amount);
    if (scratches <= .01) return false;
    var light = rgbOf(lightHex || '#fff8e0');
    var unit = Math.min(w, h);
    var count = Math.round(4 + scratches * 24);
    for (var i = 0; i < count; i++) {
      var dx = hash(seedBase + i * 4.73 + 21) * w;
      var dy = hash(seedBase + i * 7.19 + 23) * h;
      var radius = (.35 + hash(seedBase + i * 11.3 + 29) * 1.7) * (unit / 720);
      var dark = hash(seedBase + i * 15.7 + 31) > .42;
      ctx.fillStyle = dark
        ? 'rgba(3,2,1,' + ((.11 + scratches * .33) * (.35 + hash(seedBase + i + 2) * .65)).toFixed(4) + ')'
        : rgba(light, (.17 + scratches * .38) * (.35 + hash(seedBase + i + 4) * .65));
      ctx.beginPath();
      ctx.ellipse(dx, dy, radius * (1.2 + hash(seedBase + i + 6) * 2.55), radius, hash(seedBase + i + 8) * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    /* A rare curled hair crossing the frame; sparse enough to stay film, not dirt. */
    if (scratches > .3 && hash(seedBase + 44.2) > .91) {
      var hx = hash(seedBase + 51.7) * w;
      var hy = hash(seedBase + 57.3) * h;
      ctx.strokeStyle = 'rgba(12,9,6,' + (.18 + scratches * .18).toFixed(4) + ')';
      ctx.lineWidth = Math.max(.7, unit * .0011);
      ctx.beginPath();
      ctx.moveTo(hx - unit * .045, hy + unit * .012);
      ctx.quadraticCurveTo(hx, hy - unit * .028, hx + unit * .055, hy + unit * .006);
      ctx.stroke();
    }
    return true;
  }

  /* ------------------------------------------------ grain -------------------------------------------------- */
  /* Animated silver/black grain plotted directly; deterministic offline. */
  function paintGrain(ctx, w, h, seedBase, amount, lightHex) {
    var intensity = clamp(amount);
    if (intensity <= .01) return false;
    var light = rgbOf(lightHex || '#fff8e8');
    var count = Math.round(400 + intensity * 1650);
    for (var i = 0; i < count; i++) {
      var gx = hash(seedBase + i * 1.918 + 71) * w;
      var gy = hash(seedBase + i * 3.113 + 73) * h;
      var lightDot = hash(seedBase + i * 4.271 + 79) > .48;
      var alpha = (.027 + hash(seedBase + i * 5.719 + 83) * .15) * (.25 + intensity * .75);
      ctx.fillStyle = lightDot ? rgba(light, alpha) : 'rgba(0,0,0,' + (alpha * 1.25).toFixed(4) + ')';
      var size = hash(seedBase + i * 6.331 + 89) > .82 ? 2 : 1;
      ctx.fillRect(gx, gy, size, size);
    }
    return true;
  }

  /* ------------------------------------------- filmic grain tiles ------------------------------------------ */
  /* Real emulsion grain is clumped luminance noise, not single pixels. Pre-rendered noise tiles
     (deterministic) are laid over the frame at a per-frame random offset, 24 times a second. */
  var tileCache = null;
  function grainTiles() {
    if (tileCache) return tileCache;
    tileCache = [];
    if (typeof document === 'undefined') return tileCache;
    for (var t = 0; t < 6; t++) {
      var light = document.createElement('canvas'), dark = document.createElement('canvas');
      light.width = light.height = dark.width = dark.height = 256;
      var lc = light.getContext('2d'), dc = dark.getContext('2d');
      if (!lc || !dc || typeof lc.createImageData !== 'function') continue;
      var li = lc.createImageData(256, 256), di = dc.createImageData(256, 256);
      for (var y = 0; y < 256; y++) for (var x = 0; x < 256; x++) {
        /* Blend two octaves so grains clump a little instead of reading as TV static. */
        var n = hash(t * 977 + y * 256 + x) * .65 + hash(t * 313 + (y >> 1) * 131 + (x >> 1) * 7.7) * .35;
        var o = (y * 256 + x) * 4;
        li.data[o] = li.data[o + 1] = li.data[o + 2] = 255; li.data[o + 3] = Math.round(Math.pow(n, 2.6) * 255);
        di.data[o] = di.data[o + 1] = di.data[o + 2] = 0;   di.data[o + 3] = Math.round(Math.pow(1 - n, 2.6) * 255);
      }
      lc.putImageData(li, 0, 0); dc.putImageData(di, 0, 0);
      tileCache.push({ light: light, dark: dark });
    }
    return tileCache;
  }
  /* mode: 'frame' lays light+dark grain over everything painted so far; 'atop' only grains existing pixels (text). */
  function paintGrainTiles(ctx, w, h, seedBase, amount, mode, stockScale) {
    var intensity = clamp(amount);
    var tiles = grainTiles();
    if (intensity <= .01 || !tiles.length) return false;
    var scale = Math.max(1, Math.min(w, h) / 620) * (stockScale || 1);
    var size = 256 * scale;
    var tile = tiles[Math.floor(hash(seedBase + 5.5) * tiles.length) % tiles.length];
    var ox = -hash(seedBase + 9.1) * size, oy = -hash(seedBase + 11.3) * size;
    ctx.save();
    var passes = mode === 'atop'
      ? [['source-atop', tile.dark, .55 * intensity], ['source-atop', tile.light, .22 * intensity]]
      : [['screen', tile.light, .34 * intensity], ['source-over', tile.dark, .5 * intensity]];
    passes.forEach(function (pass) {
      ctx.globalCompositeOperation = pass[0];
      ctx.globalAlpha = Math.min(1, pass[2]);
      for (var y = oy; y < h; y += size) for (var x = ox; x < w; x += size) ctx.drawImage(pass[1], x, y, size, size);
    });
    ctx.restore();
    return true;
  }

  /* ------------------------------------------------ light leak ---------------------------------------------- */
  /* Seeded warm flare rolling in from a frame edge. One leak per ~12.5 s roll; the side,
     height along the edge, reach and strength are all seeded by the roll index, so the
     leak migrates across a reel deterministically. Drawn with 'screen' so it lifts the
     blacks like real light wrapping through a projector gate. */
  function paintLightLeak(ctx, w, h, time, amount) {
    var leak = clamp(amount);
    if (leak <= .02) return false;
    var t = Number(time) || 0;
    var period = 12.5;
    var shifted = t + 2.35;
    var roll = Math.floor(shifted / period);
    var phase = (shifted - roll * period) / period;          /* 0..1 within this roll */
    var env = Math.pow(Math.max(0, Math.sin(Math.PI * phase)), 2.4);
    if (env <= .03) return false;
    var unit = Math.min(w, h);
    var seed = roll * 17.13 + 5.7;
    var side = Math.floor(hash(seed + 3) * 4);               /* 0 top, 1 right, 2 bottom, 3 left */
    var along = .12 + hash(seed + 1) * .76 + (hash(seed + 6) - .5) * .18 * Math.sin(t * .5 + seed);
    var reach = unit * (.2 + hash(seed + 2) * .24);
    var strength = leak * env * (.55 + .4 * hash(seed + 4));
    /* Each roll burns a different film hue: amber, ember red or rose. */
    var palettes = [
      { wedge: [255, 186, 105], hot: [255, 228, 160], flare: [255, 170, 95] },
      { wedge: [255, 128, 92],  hot: [255, 205, 150], flare: [255, 120, 80] },
      { wedge: [255, 148, 152], hot: [255, 218, 190], flare: [255, 130, 140] }
    ];
    var pal = palettes[Math.floor(hash(roll * 7.7 + 13.3) * 3) % 3];
    var anchorX = clamp(along) * w, anchorY = clamp(along) * h;

    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    /* Broad warm wedge rolling in from the chosen edge. */
    var wedge = null;
    if (side === 0) wedge = ctx.createLinearGradient(0, 0, 0, reach);
    else if (side === 2) wedge = ctx.createLinearGradient(0, h, 0, h - reach);
    else if (side === 1) wedge = ctx.createLinearGradient(w, 0, w - reach, 0);
    else wedge = ctx.createLinearGradient(0, 0, reach, 0);
    if (wedge) {
      wedge.addColorStop(0, rgba(pal.wedge, strength * .8));
      wedge.addColorStop(.45, rgba(pal.wedge, strength * .3));
      wedge.addColorStop(1, rgba(pal.wedge, 0));
      ctx.fillStyle = wedge;
      ctx.fillRect(0, 0, w, h);
    }

    /* Hotter narrow band right at the gate edge. */
    var bandReach = reach * .38;
    var band = null;
    if (side === 0) band = ctx.createLinearGradient(0, 0, 0, bandReach);
    else if (side === 2) band = ctx.createLinearGradient(0, h, 0, h - bandReach);
    else if (side === 1) band = ctx.createLinearGradient(w, 0, w - bandReach, 0);
    else band = ctx.createLinearGradient(0, 0, bandReach, 0);
    if (band) {
      band.addColorStop(0, rgba(pal.hot, strength * .62));
      band.addColorStop(1, rgba(pal.hot, 0));
      ctx.fillStyle = band;
      ctx.fillRect(0, 0, w, h);
    }

    /* Soft flare spot where the leak enters along the edge. */
    var flareR = unit * (.3 + hash(seed + 5) * .22);
    var fx = side === 0 || side === 2 ? anchorX : (side === 1 ? w : 0);
    var fy = side === 0 ? 0 : (side === 2 ? h : anchorY);
    var flare = ctx.createRadialGradient(fx, fy, 0, fx, fy, flareR);
    flare.addColorStop(0, rgba(pal.hot, strength * .75));
    flare.addColorStop(.5, rgba(pal.flare, strength * .25));
    flare.addColorStop(1, rgba(pal.flare, 0));
    ctx.fillStyle = flare;
    ctx.fillRect(fx - flareR, fy - flareR, flareR * 2, flareR * 2);

    ctx.restore();
    return true;
  }

  root.kefeFilmAnalog = {
    clamp: clamp,
    hash: hash,
    frameSeed: frameSeed,
    rgbOf: rgbOf,
    rgba: rgba,
    paintFlicker: paintFlicker,
    paintScratches: paintScratches,
    paintDust: paintDust,
    paintGrain: paintGrain,
    paintGrainTiles: paintGrainTiles,
    paintLightLeak: paintLightLeak
  };
})(typeof window !== 'undefined' ? window : this);
