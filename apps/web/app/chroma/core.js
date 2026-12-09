/* SPECTRUM BLOOM — pure field, shader-source and audio-mapping core.
   No DOM, no WebGL: the browser renderer and the Node tests share this file so
   the fragment shader and the audio mapping can be exercised directly. */
(function (root, factory) {
  const core = factory();
  if (typeof module === "object" && module.exports) module.exports = core;
  else root.SpectrumBloomCore = core;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  /* Two scenes, both authored GIFs decoded at runtime.
     1) SPECTRUM BLOOM — the supplied 800 × 600 ribbon. Its arch is centred near
        (398, 273) with a bright radius of roughly 300 px, so a 760 px square
        plate covers the artwork with breathing room for bloom overrun while
        every sampled texel stays inside the reference.
     2) CHROMATIC ORB — the original 500 × 500 scene: a faceted rainbow sphere
        on black, so its ground is the source's own black and its plate is a
        centred square. */
  const SCENES = [
    {
      id: "bloom",
      title: "Spectrum bloom",
      source: "./app/chroma/spectrum-bloom.gif",
      width: 800,
      height: 600,
      centre: [398, 273],
      plate: 760,
      ground: 0.1333,
      gain: 1,
      edgeFade: 0.085,
    },
    {
      id: "orb",
      title: "Chromatic orb",
      source: "./app/chroma/chromatic-orb.gif",
      width: 500,
      height: 500,
      centre: [250, 250],
      plate: 460,
      ground: 0,
      gain: 1,
      edgeFade: 0.0,
    },
  ];
  const SCENE_IDS = SCENES.map(scene => scene.id);
  const DEFAULT_SCENE = "bloom";

  function scene(id) {
    return SCENES.find(entry => entry.id === id) || SCENES[0];
  }

  /* Geometry is derived from a scene so the shader, the CPU fallback and the
     tests all read the same numbers. Exported for the default (bloom) scene for
     backwards compatibility with the editor's CHROMA wrapper. */
  const SOURCE_WIDTH = SCENES[0].width;
  const SOURCE_HEIGHT = SCENES[0].height;
  const ARCH_CENTRE = SCENES[0].centre;
  const PLATE_SIZE = SCENES[0].plate;
  const PLATE_ORIGIN = [ARCH_CENTRE[0] - PLATE_SIZE / 2, ARCH_CENTRE[1] - PLATE_SIZE / 2];
  const ARCH_RADIUS = 300 / (PLATE_SIZE / 2);  // normalised plate units
  const BLOOM_FIRST = 0;
  const BLOOM_LAST = 66;
  const FRAME_DELAY = 0.03;                    // s per reference frame (3 cs)
  const LOOP_SECONDS = 88 * 30 / 1000;         // 2.64 s
  const PLAIN_FRAME = 0;                       // calm, unremarkable dome
  const LACE_FRAME = 44;                       // reference peak detail
  const CALM_FRAME = 66;                       // smooth hold before the loop

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const fract = value => value - Math.floor(value);
  const mix = (a, b, t) => a + (b - a) * t;

  function smoothstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  /* CPU mirror of the shader's value noise + fbm. Used by the Canvas 2D
     compatibility renderer and the Node tests, never on the WebGL path. */
  function noise2D(x, y) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const hash = (a, b) => fract(Math.sin(a * 127.1 + b * 311.7) * 43758.5453123);
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = hash(ix, iy);
    const b = hash(ix + 1, iy);
    const c = hash(ix, iy + 1);
    const d = hash(ix + 1, iy + 1);
    return mix(mix(a, b, ux), mix(c, d, ux), uy);
  }

  function fbm2D(x, y, octaves) {
    let total = 0;
    let amplitude = 0.5;
    let px = x;
    let py = y;
    const count = octaves || 4;
    for (let i = 0; i < count; i += 1) {
      total += amplitude * noise2D(px, py);
      px = px * 2.02 + 1.7;
      py = py * 2.02 + 9.2;
      amplitude *= 0.5;
    }
    return total;
  }

  /* Frame position (0..1 in loop) → reference frame index. The calm hold is
     longer than the bloom, exactly as in the reference: frames 0–6 are plain,
     lace opens 7–44, and the hold returns 66–87 before the loop restarts. */
  function bloomIndex(cycle, shape) {
    const t = fract(cycle);
    const k = shape === undefined ? 1 : shape;
    let index;
    if (t < 0.30) index = mix(PLAIN_FRAME, PLAIN_FRAME + 6, smoothstep(0, 0.30, t));
    else if (t < 0.52) index = mix(PLAIN_FRAME + 6, LACE_FRAME, smoothstep(0.30, 0.52, t));
    else index = mix(LACE_FRAME, CALM_FRAME, smoothstep(0.52, 0.86, Math.pow(t, 1 / k)));
    return clamp(index, 0, 87);
  }

  /* Bass fast-forwards the bloom over the reference itself; mids add life but
     never detach the sample from the supplied artwork. */
  function advance(time, dt, settings, audio) {
    const flow = settings && settings.flow !== undefined ? settings.flow : 1;
    const reactivity = settings && settings.reactivity !== undefined ? settings.reactivity : 1;
    const bass = audio && audio.active ? clamp(audio.bass, 0, 1) : 0;
    return time + dt * flow * (1 + bass * reactivity * 0.5);
  }

  /* Audio → uniforms. Loud bass climbs the reference's bloom; mids twist the
     ribs; treble lights the rim. */
  function audioUniforms(settings, audio) {
    const reactivity = settings && settings.reactivity !== undefined ? settings.reactivity : 1;
    const distortion = settings && settings.distortion !== undefined ? settings.distortion : 0.4;
    const gain = audio && audio.active ? 1 : 0;
    const bass = gain ? clamp(audio.bass, 0, 1) : 0;
    const mid = gain ? clamp(audio.mid, 0, 1) : 0;
    const high = gain ? clamp(audio.high, 0, 1) : 0;
    const level = gain ? clamp(audio.level, 0, 1) : 0;
    return {
      bass: bass * reactivity,
      mid: mid * reactivity,
      high: high * reactivity,
      level: level * reactivity,
      /* The reference dome stays put; bass breathes it by ≤ 3%. */
      pulse: 1 + bass * reactivity * 0.03,
      twist: mid * reactivity * 0.28,
      warp: 0.012 + reactivity * (0.016 + mid * 0.05) + (distortion - 0.4) * 0.09,
      rim: high * reactivity * 0.5,
      energy: level * reactivity * 0.08,
      /* One extra frame of reference bloom per unit of bass energy. */
      bloom: bass * reactivity * 14,
    };
  }

  /* Frame time for the given clock and audio. Audio bloom speeds the passage
     through the reference; it never jumps outside it. */
  function referenceTime(time, uniforms) {
    return time + uniforms.bloom * FRAME_DELAY;
  }

  const VERTEX_SHADER = `
    attribute vec2 aPosition;
    void main() { gl_Position = vec4(aPosition, 0.0, 1.0); }
  `;

  const FRAGMENT_SHADER = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
      precision highp float;
    #else
      precision mediump float;
    #endif

    uniform vec2  uResolution;
    uniform sampler2D uSource;    /* full 800 × 600 reference frame */
    uniform vec2  uSourceSize;
    uniform vec2  uPlateOrigin;   /* px origin of the square plate */
    uniform float uPlateSize;     /* px side of the square plate */
    uniform vec3  uGround;        /* source's own background colour */
    uniform float uGain;          /* per-scene exposure */
    uniform float uEdgeFade;      /* plate margin dissolved into the ground */
    uniform vec2  uRotation;      /* yaw, pitch */
    uniform float uZoom;
    uniform float uTime;
    uniform float uPulse;
    uniform float uTwist;
    uniform float uWarp;
    uniform float uRim;
    uniform float uEnergy;
    uniform float uGlow;
    uniform float uPalette;
    uniform float uReactivity;
    uniform float uBass;
    uniform float uMid;
    uniform float uHigh;
    uniform float uLevel;

    mat2 rotate2d(float angle) {
      float c = cos(angle), s = sin(angle);
      return mat2(c, -s, s, c);
    }

    vec3 rgb2hsv(vec3 c) {
      vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
      vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
      vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
      float d = q.x - min(q.w, q.y);
      float e = 1.0e-10;
      return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x);
    }

    vec3 hsv2rgb(vec3 c) {
      vec3 rgb = clamp(abs(mod(c.x * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
      return c.z * mix(vec3(1.0), rgb, c.y);
    }

    vec3 colourway(vec3 source) {
      if (uPalette < 0.5) return source;
      vec3 hsv = rgb2hsv(source);
      if (hsv.y < 0.02 || hsv.z < 0.005) return source;
      if (uPalette < 1.5) hsv.x = mix(0.14, 0.47, hsv.x);
      else if (uPalette < 2.5) hsv.x = fract(0.94 + hsv.x * 0.22);
      else hsv.x = mix(0.48, 0.78, hsv.x);
      hsv.y = min(1.0, hsv.y * 1.04);
      return hsv2rgb(hsv);
    }

    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }

    float valueNoise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
                 mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
    }

    float fbm(vec2 p) {
      float total = 0.0;
      float amplitude = 0.5;
      for (int i = 0; i < 4; i++) {
        total += amplitude * valueNoise(p);
        p = p * 2.02 + vec2(1.7, 9.2);
        amplitude *= 0.5;
      }
      return total;
    }

    /* Screen (viewport) space → normalised plate coordinates (0..1 across the
       828 px plate), keeping the reference's 4:3 pixel aspect. */
    vec2 plateCoord(vec2 viewport, float unit) {
      vec2 pixels = viewport / unit * uPlateSize + uPlateSize * 0.5;
      return pixels / uPlateSize;
    }

    void main() {
      float unit = min(uResolution.x, uResolution.y);
      vec2 p = (gl_FragCoord.xy - 0.5 * uResolution.xy) / unit;

      p /= uZoom * uPulse;
      p = rotate2d(uRotation.x * 0.22) * p;
      p.x += p.y * uRotation.y * 0.12;
      p = rotate2d(uTwist * 0.6) * p;

      /* Liquid flow: the reference's own lace is pushed around by a slow
         two-axis warp. Defaults are subtle; distortion and mids add travel. */
      float n1 = fbm(p * 3.1 + vec2(0.0, uTime * 0.10));
      float n2 = fbm(p * 3.1 + vec2(4.2, 1.7) - vec2(uTime * 0.08, 0.0));
      p += (vec2(n1, n2) - 0.5) * uWarp;

      /* Plate coordinate in normalised (0..1) plate units. */
      vec2 plate = vec2(0.5) + vec2(p.x, -p.y);
      /* Source pixel for that plate coordinate. */
      vec2 sourceUV = (uPlateOrigin + plate * uPlateSize) / uSourceSize;
      vec2 clampedUV = clamp(sourceUV, 0.0, 1.0);
      vec3 source = texture2D(uSource, clampedUV).rgb;

      /* Distance to the plate border, in plate units. */
      vec2 border = min(plate, vec2(1.0) - plate);
      float plateFade = uEdgeFade <= 0.0 ? 1.0 : smoothstep(0.0, uEdgeFade, min(border.x, border.y));

      float r = length(plate - 0.5) * 2.0;
      float rim = smoothstep(0.0, 0.16, r) * (1.0 - smoothstep(0.74, 0.98, r));
      vec3 colour = colourway(source);

      /* Edge light from treble, kept on the dome's rim. */
      vec3 edge = vec3(0.45, 0.58, 1.0) * rim * uRim * 0.30
                + vec3(1.0, 0.62, 0.28) * rim * uRim * 0.10;
      colour += edge;
      colour *= 1.0 + uEnergy;

      if (uGlow > 0.001) {
        vec2 texel = vec2(2.0 / uPlateSize);
        vec3 soft = texture2D(uSource, clamp(sourceUV + vec2(texel.x, 0.0), 0.0, 1.0)).rgb;
        soft += texture2D(uSource, clamp(sourceUV - vec2(texel.x, 0.0), 0.0, 1.0)).rgb;
        soft += texture2D(uSource, clamp(sourceUV + vec2(0.0, texel.y), 0.0, 1.0)).rgb;
        soft += texture2D(uSource, clamp(sourceUV - vec2(0.0, texel.y), 0.0, 1.0)).rgb;
        colour += colourway(soft * 0.25) * uGlow * (0.12 + uHigh * uReactivity * 0.22);
      }

      /* The reference's own grain, kept light so the plate stays clean. */
      float grain = hash(gl_FragCoord.xy + fract(uTime) * 97.0) - 0.5;
      colour += grain * 0.010 * plateFade;

      /* The plate's outer margin dissolves into the reference's own ground
         (#222222) so the 4:3 arch sits in air on any stage ratio — no seam,
         no stretched edge texels. The arch itself never reaches this band. */
      colour = mix(uGround, colour, plateFade);

      /* Per-scene exposure keeps both sources at the same apparent brightness. */
      colour *= uGain;

      gl_FragColor = vec4(clamp(colour, 0.0, 1.0), 1.0);
    }
  `;

  return {
    SOURCE_WIDTH,
    SOURCE_HEIGHT,
    ARCH_CENTRE,
    PLATE_SIZE,
    PLATE_ORIGIN,
    ARCH_RADIUS,
    SCENES,
    SCENE_IDS,
    DEFAULT_SCENE,
    scene,
    LOOP_SECONDS,
    FRAME_DELAY,
    BLOOM_FIRST,
    BLOOM_LAST,
    PLAIN_FRAME,
    LACE_FRAME,
    CALM_FRAME,
    VERTEX_SHADER,
    FRAGMENT_SHADER,
    clamp,
    fract,
    smoothstep,
    noise2D,
    fbm2D,
    bloomIndex,
    advance,
    audioUniforms,
    referenceTime,
  };
});
