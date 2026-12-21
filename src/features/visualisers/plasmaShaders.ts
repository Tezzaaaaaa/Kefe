/**
 * GLSL lifted from the supplied `visualiser-suite.html` plasma scene so the
 * Studio port renders the same fields as the reference (eye + wave modes,
 * audio-data textures, bloom and composite). Kept verbatim, including the
 * original comments.
 */
export const QUAD_VERTEX = `attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`
;

export const PLASMA_PRELUDE = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 vUv;

uniform vec2  uRes;
uniform float uTime;
uniform float uHue;      // 0..1 master hue
uniform float uSat;      // master saturation (wobble)
uniform float uLum;      // master luminance  (wobble)
uniform float uBass, uMid, uTreble, uEnergy, uBeat;
uniform float uSens, uGlow;
uniform float uIdle;     // 1 = no audio source (procedural life)
uniform sampler2D uSpec; // 64x1  R = log band energy 0..1
uniform sampler2D uWave; // 512x1 G = time L (packed .5), B = time R (packed .5)

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p = p * 2.03 + vec2(17.31, 9.17);
    a *= 0.5;
  }
  return v;
}
float fbm3(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 3; i++) {
    v += a * vnoise(p);
    p = p * 2.11 + vec2(11.7, 5.3);
    a *= 0.5;
  }
  return v;
}
vec3 hsv2rgb(vec3 c) {
  vec3 p = abs(fract(c.xxx + vec3(0.0, 2.0/3.0, 1.0/3.0)) * 6.0 - 3.0);
  return c.z * mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), c.y);
}`
;

export const EYE_FRAGMENT = PLASMA_PRELUDE + `void main() {
  vec2 frag = gl_FragCoord.xy;
  float mn = min(uRes.x, uRes.y);
  vec2 uv = (frag - 0.5 * uRes) / mn;      // centred, unit = min dimension
  float r = length(uv);
  float ang = atan(uv.y, uv.x);
  float t = uTime;

  /* ---------- geometry ---------- */
  float pulse = 1.0 + 0.055 * uBass * uSens + 0.07 * uBeat;
  float rimR = 0.335 * pulse;

  // slow morphing edge wobble (periodic in angle)
  float wob = fbm(vec2(cos(ang), sin(ang)) * 1.7 + vec2(t * 0.21, -t * 0.16)) - 0.5;
  float edge = rimR + wob * 0.024;
  float d = r - edge;                        // <0 inside disc

  // slow field rotation (matches gif's drifting fibre pattern)
  float rot = t * 0.055;
  float angR = ang + rot;
  vec2 cp = vec2(cos(angR), sin(angR));      // seam-free angular coordinate

  /* ---------- radial fibres inside the disc ---------- */
  // layer 1 — broad strands, radius-dependent angular wiggle
  float w1 = (fbm(vec2(r * 5.0, t * 0.33)) - 0.5) * 0.34;
  float f1 = fbm(cp * 6.5 + vec2(0.0, -r * 2.2 + t * 0.14));
  float ridge1 = pow(max(1.0 - abs(f1 * 2.0 - 1.0), 0.0), 5.0);

  // layer 2 — fine hairs, counter drift
  float w2 = (fbm(vec2(r * 9.0 + 7.0, t * 0.47)) - 0.5) * 0.5;
  float angR2 = angR * 1.0 + w2 + 1.7;
  vec2 cp2 = vec2(cos(angR2), sin(angR2));
  float f2 = fbm(cp2 * 21.0 + vec2(0.0, -r * 5.5 - t * 0.23));
  float ridge2 = pow(max(1.0 - abs(f2 * 2.0 - 1.0), 0.0), 8.0);

  // layer 3 — sparse bright filaments (the whitish streaks in the gif)
  float f3 = fbm(cp * 3.1 + vec2(4.2, r * 1.4 - t * 0.1));
  float ridge3 = pow(max(1.0 - abs(f3 * 2.0 - 1.0), 0.0), 14.0);

  float fibres = ridge1 * 0.66 + ridge2 * 0.72 + ridge3 * 0.85;
  fibres *= 0.45 + 0.45 * uTreble * uSens + 0.15 * uEnergy;

  /* ---------- centre hole (irregular, morphing, beat-dilated) ---------- */
  vec2 hp = vec2(cos(ang * 1.0 + t * 0.4), sin(ang * 1.0 - t * 0.31));
  float lobes = fbm(hp * 2.6 + vec2(t * 0.2, 3.0));          // 2–3 lobed morph
  float holeR = 0.047 + 0.024 * (lobes - 0.5) * 1.2
                     + 0.020 * uBeat + 0.010 * uBass;
  holeR = max(holeR, 0.024);
  float holeMask = smoothstep(holeR, holeR + 0.016, r);      // 0 inside hole

  /* ---------- hue zones (measured from gif frames) ----------
     rays = base, disc = base+0.45, hot core = base+0.85       */
  float hRays = uHue;
  float hDisc = uHue + 0.45 + 0.05 * sin(t * 0.6);
  float hCore = uHue + 0.85;

  // per-fibre hue jitter + occasional complementary streaks
  float jit = (fbm(cp * 4.0 + vec2(9.0, 2.0)) - 0.5) * 0.16;
  float streak = pow(max(1.0 - abs(f1 * 2.0 - 1.0), 0.0), 10.0);

  float zoneCore = smoothstep(0.17, 0.05, r);                // 1 near hole

  vec3 discCol  = hsv2rgb(vec3(fract(hDisc + jit), 0.62 * uSat, uLum));
  vec3 coreCol  = hsv2rgb(vec3(fract(hCore + jit * 0.5), 0.55 * uSat, uLum));
  vec3 mixCol   = mix(discCol, coreCol, zoneCore * 0.85);
  // complementary bright streaks (rainbow fibre look in gif frames 7/9)
  vec3 altCol   = hsv2rgb(vec3(fract(hDisc + 0.5 + jit), 0.8 * uSat, uLum));

  /* ---------- outer rays ---------- */
  vec2 rp = vec2(cos(ang - t * 0.04), sin(ang - t * 0.04));
  float rn1 = fbm(rp * 8.0 + vec2(0.0, r * 1.1));
  float rays = pow(max(1.0 - abs(rn1 * 2.0 - 1.0), 0.0), 5.5);
  float rn2 = fbm(rp * 19.0 + 11.0);
  rays += 0.65 * pow(max(1.0 - abs(rn2 * 2.0 - 1.0), 0.0), 8.0);
  float rayFall = exp(-max(d, 0.0) * 2.6) * smoothstep(-0.012, 0.02, d);
  // gif frames vary wildly in ray brightness → slow wander × audio
  float wander = fbm(vec2(t * 0.5, 4.7));
  float rayGain = (0.30 + 0.95 * wander) * (0.42 + 0.55 * uEnergy + 0.9 * uBeat + 0.25 * uTreble);

  /* ---------- background ---------- */
  float vig = 1.0 - smoothstep(0.35, 1.05, r);
  vec3 bg = hsv2rgb(vec3(fract(hRays), 0.7 * uSat, (0.035 + 0.05 * uEnergy) * uLum))
            * (0.35 + 0.65 * vig);

  /* ---------- compose ---------- */
  vec3 col = bg;

  // outer rays (base hue, slightly darker / redder than disc)
  vec3 rayCol = hsv2rgb(vec3(fract(hRays + 0.03 * (rn1 - 0.5)), 0.78 * uSat, uLum));
  col += rayCol * rays * rayFall * rayGain * 0.37;

  // disc body
  float discMask = smoothstep(0.014, -0.012, d);
  float fill = 0.105 + 0.06 * uEnergy;
  vec3 disc = mixCol * (fill + fibres * (0.72 + 0.35 * uBeat));
  disc += altCol * streak * 0.34 * smoothstep(0.24, 0.10, r);   // inner rainbow streaks
  // hot glow around hole
  disc += coreCol * exp(-max(r - holeR, 0.0) * 18.0) * (0.38 + 0.35 * uBass) * 0.5;
  col = mix(col, disc, discMask);

  // black hole on top
  col = mix(col, vec3(0.0), 1.0 - holeMask);

  /* ---------- rim ---------- */
  vec3 rimHue = hsv2rgb(vec3(fract(hDisc), 0.62 * uSat, 1.0));
  vec3 haloCol = mix(rimHue,
                     hsv2rgb(vec3(fract(hRays), 0.8 * uSat, 1.0)),
                     smoothstep(0.0, 0.13, d));              // inner glow → rays hue outward
  float rimCore = exp(-abs(d) * 110.0);
  float rimGlow = exp(-abs(d) * 34.0);
  float rimHalo = exp(-abs(d) * 6.5);

  col += vec3(1.0, 0.99, 0.97) * rimCore * (0.80 + 0.40 * uBeat);
  col += rimHue * rimGlow * (0.22 + 0.22 * uEnergy) * uGlow;
  col += haloCol * rimHalo * 0.085 * uGlow * (0.5 + rayGain * 0.5);

  // pale boundary outline (clearly visible on gif frames 6,7,12…)
  float outline = smoothstep(0.0065, 0.0015, abs(d + 0.003));
  col += vec3(0.9, 0.96, 1.0) * outline * 0.42;

  /* ---------- grain (the gif is heavily grained) ---------- */
  float g = hash21(frag + fract(t * 13.7) * vec2(171.0, 293.0));
  col += (g - 0.5) * 0.065;

  /* ---------- tone-map ---------- */
  col = 1.0 - exp(-max(col, 0.0) * (0.95 + 0.50 * uGlow));
  col = pow(col, vec3(0.96));
  gl_FragColor = vec4(col, 1.0);
}`
;

export const WAVE_FRAGMENT = PLASMA_PRELUDE + `void main() {
  vec2 frag = gl_FragCoord.xy;
  float x = frag.x / uRes.x;                     // 0..1
  float y = (frag.y - 0.5 * uRes.y) / uRes.y;    // -0.5..0.5
  float t = uTime;

  /* ---------- bow-tie envelope (measured: edges ≈ full height) ---------- */
  float ex = abs(x * 2.0 - 1.0);                  // 0 centre → 1 edges
  float env = mix(0.17, 1.0, pow(ex, 1.35));
  env *= 0.75 + 0.30 * uEnergy * uSens + 0.20 * uBass;

  // per-column spectrum energy (log bands across width)
  float spec = texture2D(uSpec, vec2(x, 0.5)).r;
  spec = spec * 0.75 + 0.25 * (0.4 + 0.6 * spec);

  float amp = env * (0.30 + 0.16 * uMid * uSens) * (0.60 + 0.75 * spec);

  /* ---------- plasma strands ---------- */
  vec3 strandCol = vec3(0.0);
  for (int i = 0; i < 30; i++) {
    float fi = float(i);
    float k  = fi / 29.0;                                  // 0..1 across strands
    float ph = fi * 1.618;
    float fr = 19.0 + fi * 3.4;

    float wob = fbm3(vec2(x * 6.5 + fi * 3.17, t * 0.55 + fi * 0.73)) - 0.5;
    float yk = amp * ( sin(x * fr        + t * (1.15 + 0.28 * sin(fi)) + ph)       * 0.55
                     + sin(x * fr * 2.15 - t * 1.65 + ph * 2.0)                     * 0.27
                     + wob * 1.65 );

    float ridge = exp(-abs(y - yk) * (40.0 + 34.0 * mod(fi, 3.0)));

    float w = 0.45 + 0.55 * sin(fi * 2.4);
    // hue per strand: wide spread, edges shift down-hue (toward red/orange),
    // every 3rd strand jumps to the complementary family (gif shows this mix)
    float hs = fract(uHue + (k - 0.5) * 0.42 - 0.16 * ex + 0.05 * sin(fi * 3.0 + t * 0.35));
    if (mod(fi, 3.0) < 1.0) hs = fract(hs + 0.47);
    vec3 c = hsv2rgb(vec3(hs, 0.95 * uSat, uLum));
    strandCol += c * ridge * (0.35 + 0.85 * spec) * (0.35 + 0.65 * w);
  }
  strandCol *= 0.185;

  /* ---------- fine vertical spikes (gives the hairy plasma look) ---------- */
  float sx = x * 170.0;
  float sp1 = fbm3(vec2(sx, t * 2.1));
  float sp2 = fbm3(vec2(sx * 2.6 + 41.0, t * 3.2 + 5.0));
  float spikes = pow(max(sp1 * 0.72 + sp2 * 0.58 - 0.33, 0.0), 1.55);

  float h = amp * 1.25;
  float vfall = exp(-pow(abs(y) / max(h, 1e-4), 2.0) * 2.8);
  float clump = 0.45 + 0.80 * fbm3(vec2(x * 13.0, t * 0.45));
  float spikeI = spikes * clump * vfall * (0.40 + 0.95 * env) * (0.70 + 0.6 * uTreble * uSens);
  vec3 spikeCol = hsv2rgb(vec3(fract(uHue - 0.17 * ex + 0.05 * sin(sx)), 0.95 * uSat, uLum));

  /* ---------- white-hot braided stereo core ---------- */
  float wl = (texture2D(uWave, vec2(x, 0.5)).g - 0.5) * 2.0;   // left  (-1..1)
  float wr = (texture2D(uWave, vec2(x, 0.5)).b - 0.5) * 2.0;   // right
  float cscale = 0.22 * (0.50 + 0.60 * uEnergy);
  float cy1 = wl * cscale;
  float cy2 = wr * cscale;
  float core1 = exp(-abs(y - cy1) * 170.0);
  float core2 = exp(-abs(y - cy2) * 170.0);
  float glow1 = exp(-abs(y - cy1) * 78.0);
  float glow2 = exp(-abs(y - cy2) * 78.0);
  vec3 coreCol = mix(vec3(1.0), hsv2rgb(vec3(fract(uHue + 0.05), 0.35 * uSat, 1.0)), 0.22);

  /* ---------- compose ---------- */
  vec3 col = vec3(0.0);
  col += strandCol;
  col += spikeCol * spikeI * 2.0;
  col += coreCol * (core1 + core2) * (1.05 + 0.4 * uBeat);
  col += coreCol * (glow1 + glow2) * 0.14 * uGlow;
  // horizontal haze along the axis (faint coloured breath around the core)
  col += hsv2rgb(vec3(fract(uHue), 0.75 * uSat, 1.0))
         * exp(-abs(y) * 16.0) * 0.055 * (0.35 + 0.75 * env) * uGlow;

  /* ---------- grain ---------- */
  float g = hash21(frag + fract(t * 11.3) * vec2(113.0, 331.0));
  col += (g - 0.5) * 0.05;

  /* ---------- tone-map ---------- */
  col = 1.0 - exp(-max(col, 0.0) * (1.22 + 0.55 * uGlow));
  col = pow(col, vec3(0.95));
  gl_FragColor = vec4(col, 1.0);
}`
;

export const DOWN_FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 vUv;
uniform sampler2D uTex;
void main() {
  vec3 c = texture2D(uTex, vUv).rgb;
  vec3 b = max(c - 0.18, 0.0);
  gl_FragColor = vec4(b * 1.15 + c * 0.18, 1.0);
}`
;

export const BLUR_FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uDir;
void main() {
  vec3 s = texture2D(uTex, vUv).rgb * 0.2270270270;
  s += texture2D(uTex, vUv + uDir * 1.3846153846).rgb * 0.3162162162;
  s += texture2D(uTex, vUv - uDir * 1.3846153846).rgb * 0.3162162162;
  s += texture2D(uTex, vUv + uDir * 3.2307692308).rgb * 0.0702702703;
  s += texture2D(uTex, vUv - uDir * 3.2307692308).rgb * 0.0702702703;
  gl_FragColor = vec4(s, 1.0);
}`
;

export const COMPOSITE_FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 vUv;
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform float uGlow;
void main() {
  vec3 scene = texture2D(uScene, vUv).rgb;
  vec3 bloom = texture2D(uBloom, vUv).rgb;
  vec3 col = scene + bloom * (0.26 + 0.48 * uGlow);
  vec2 q = vUv - 0.5;
  col *= 1.0 - dot(q, q) * 0.55;
  gl_FragColor = vec4(col, 1.0);
}`
;
