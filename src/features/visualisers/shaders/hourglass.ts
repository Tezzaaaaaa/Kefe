/**
 * Shaders ported from the supplied `Hourglass bloom.html` reference.
 *
 * The reference is a WebGL1 scene: one full-screen triangle-strip quad, a
 * mirrored petal field pinching into a bright vertical seam, and a second
 * moiré pass. Both fragments are reproduced here unchanged apart from uniform
 * names, a gain uniform, and the studio's shared resolution/time/audio plumbing.
 */
export const HOURGLASS_FRAGMENT = `
precision highp float;
uniform vec2 uRes;
uniform float uT, uBass, uMid, uTreb, uLvl, uWidth, uGlow, uCurl, uDetail, uBands, uFlow, uPh, uHue, uPunch, uGain;
uniform vec3 C0, C1, C2, C3;

vec3 ramp(float I) {
  vec3 c = vec3(0.0);
  c = mix(c, C0, smoothstep(0.0, 0.22, I));
  c = mix(c, C1, smoothstep(0.18, 0.50, I));
  c = mix(c, C2, smoothstep(0.46, 0.80, I));
  c = mix(c, C3, smoothstep(0.76, 1.0, I));
  return c;
}

vec3 hueRot(vec3 c, float a) {
  const vec3 k = vec3(.57735);
  float ca = cos(a), sa = sin(a);
  return c * ca + cross(k, c) * sa + k * dot(k, c) * (1. - ca);
}

void main() {
  vec2 p = gl_FragCoord.xy / uRes;
  float u = p.x - .5;
  float v = p.y - .5 + .004;
  float au = abs(u), av = abs(v);
  float wob = uCurl * (.02 + .075 * uMid) * sin(av * 7. + uT * .7) * smoothstep(.02, .28, av);
  au = max(au + wob, 0.);
  float w = uWidth * (1. + uPunch * uBass * .28) * pow(av + .015, 1.18) * 1.25;
  float x = au / (w + .002);
  float t = clamp(1. - x, 0., 1.);
  float I = pow(t, 1.9);
  float cyc = .5 + .5 * cos(6.2831853 * (x * uBands - uPh));
  I *= mix(1., .5 + .5 * cyc, uFlow * .85);
  float f = sin(x * 38. - av * 26. + uT * .9) * .5 + .5;
  I *= 1. + uDetail * (.10 + .60 * uTreb) * (f - .5) * smoothstep(0., .9, t);
  float core = exp(-au * 200.) * (.3 + .3 * uLvl) * (.3 + av * 1.0);
  I = I + core * .5;
  I *= .9 + .2 * uLvl * uPunch;
  float Ic = clamp(I, 0., 1.);
  vec3 col = ramp(Ic);
  col += uGlow * pow(Ic, 3.) * C3 * .55 + uGlow * max(I - 1., 0.) * C3;
  col = hueRot(col, uHue * .0174533);
  gl_FragColor = vec4(max(col, 0.) * uGain, 1.);
}
`;

export const MOIRE_FRAGMENT = `
precision highp float;
uniform vec2 uRes;
uniform float uT, uBass, uMid, uTreb, uLvl, uK, uHue, uPh, uSpread, uGain;

float hs(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

vec3 hueRot(vec3 c, float a) {
  const vec3 k = vec3(.57735);
  float ca = cos(a), sa = sin(a);
  return c * ca + cross(k, c) * sa + k * dot(k, c) * (1. - ca);
}

void main() {
  vec2 q = (gl_FragCoord.xy - .5 * uRes) / (.5 * min(uRes.x, uRes.y)) / .94;
  float r = length(q);
  if (r > 1.) {
    gl_FragColor = vec4(0., 0., 0., 1.);
    return;
  }
  float sp = uSpread * (1. + .05 * sin(uT * .4) + .1 * uMid);
  float L = 0.;
  for (int i = 0; i < 3; i++) {
    float fx = (.16 + float(i) * .28) * sp;
    L += log(length(q - vec2(fx, 0.)) + 1e-3) + log(length(q + vec2(fx, 0.)) + 1e-3);
  }
  float ph = uK * (L + .9 * r) - uPh * 24.;
  float f = fract(ph);
  float idx = mod(floor(ph), 24.);
  float on = step(f, .32 + .06 * uTreb);
  float hsel = hs(vec2(idx, 3.1));
  vec3 c = hsel < .62 ? vec3(.22, .85, .92) : (hsel < .84 ? vec3(.55, .2, .9) : vec3(.2, 1., .45));
  c *= (.55 + .45 * hs(vec2(idx, 7.7))) * (.65 + .4 * uLvl + .3 * uBass);
  float e = smoothstep(.7, 1., r) + uTreb * .08;
  vec2 px = floor(gl_FragCoord.xy);
  float keep = step(e * 1.05, hs(px));
  vec3 col = c * on * keep;
  float sp2 = hs(px + 17.);
  if (on < .5 && sp2 > 1. - e * .22) {
    float h2 = hs(px + 3.3);
    col = h2 < .6 ? vec3(.22, .85, .92) * .7 : (h2 < .85 ? vec3(.55, .2, .9) * .8 : vec3(.2, 1., .45) * .8);
  }
  col = hueRot(col, uHue * .0174533);
  gl_FragColor = vec4(col * uGain, 1.);
}
`;
