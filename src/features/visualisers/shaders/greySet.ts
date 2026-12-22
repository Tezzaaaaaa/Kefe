/**
 * Greyscale suite.
 *
 * `OpArtFS` is the radial op-art field. `OrbVS`/`OrbFS` and `SpikeVS`/`SpikeFS`
 * are the reference 3D sphere shaders, ported verbatim from the supplied
 * `grey.html` studio (a displaced, halftone-shaded sphere). The suite supplies
 * the `position` attribute plus the usual `modelViewMatrix`, `projectionMatrix`
 * and `normalMatrix` uniforms.
 */

export const OpArtFS = `precision highp float;
uniform vec2 uRes;uniform float uT,uBass,uMid,uHigh,uDpr;
float hash(vec2 p){p=fract(p*vec2(127.1,311.7));p+=dot(p,p+34.7);return fract(p.x*p.y);}
void main(){
  vec2 vUv=gl_FragCoord.xy/uRes;
  vec2 uv=vUv;vec2 p=(uv-.5)*vec2(uRes.x/uRes.y,1.);
  float cell=.14;
  vec2 g=floor(p/cell);
  vec2 f=fract(p/cell)-.5;
  float h=hash(g);
  vec2 q=f*cell;
  float pulse=0.55+0.45*sin(uT*.9+h*6.2831);
  float rings=sin(length(q)*170.*(.8+h*.4)-uT*1.6*((g.x+g.y)*.05+1.));
  float ink=smoothstep(.2,-.2,rings);
  float edge=smoothstep(.5,.44,length(f));
  vec3 col=mix(vec3(.045),vec3(.78),ink*edge*.9);
  float vign=smoothstep(1.05,.25,length(p));
  col=mix(vec3(.02),col,vign);
  col*= .92+.08*sin(uT*3.1);
  gl_FragColor=vec4(col,1.);
}`;

export const OrbVS = `
  precision highp float;
  attribute vec3 position;
  uniform mat4 modelViewMatrix;
  uniform mat4 projectionMatrix;
  uniform mat3 normalMatrix;

  uniform float uTime;
  uniform float uSub;
  uniform float uLowMid;
  uniform float uHighMid;
  uniform float uTreble;
  uniform float uBeat;
  uniform float uSnare;
  uniform float uHatBurst;
  uniform float uBassPunch;
  uniform float uMidShear;
  uniform float uWaveSculpt;
  uniform float uShearPhase;
  uniform vec3 uHoverPoint;
  uniform float uHoverStrength;

  varying vec3 vNormal;
  varying vec3 vViewPosition;
  varying vec3 vLocalPos;
  varying float vDisplacement;
  varying float vCrest;
  varying float vShear;

  vec3 m289v3(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec4 m289v4(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec4 perm4(vec4 x) { return m289v4(((x * 34.0) + 1.0) * x); }
  vec4 invSqrt4(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

  float simplex3(vec3 v) {
    const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
    const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);

    vec3 i  = floor(v + dot(v, C.yyy));
    vec3 x0 = v - i + dot(i, C.xxx);

    vec3 g = step(x0.yzx, x0.xyz);
    vec3 l = 1.0 - g;
    vec3 i1 = min(g.xyz, l.zxy);
    vec3 i2 = max(g.xyz, l.zxy);

    vec3 x1 = x0 - i1 + C.xxx;
    vec3 x2 = x0 - i2 + C.yyy;
    vec3 x3 = x0 - D.yyy;

    i = m289v3(i);
    vec4 p = perm4(perm4(perm4(
              i.z + vec4(0.0, i1.z, i2.z, 1.0))
            + i.y + vec4(0.0, i1.y, i2.y, 1.0))
            + i.x + vec4(0.0, i1.x, i2.x, 1.0));

    float n_ = 0.142857142857;
    vec3 ns = n_ * D.wyz - D.xzx;

    vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
    vec4 x_ = floor(j * ns.z);
    vec4 y_ = floor(j - 7.0 * x_);

    vec4 x = x_ * ns.x + ns.yyyy;
    vec4 y = y_ * ns.x + ns.yyyy;
    vec4 h = 1.0 - abs(x) - abs(y);

    vec4 b0 = vec4(x.xy, y.xy);
    vec4 b1 = vec4(x.zw, y.zw);

    vec4 s0 = floor(b0) * 2.0 + 1.0;
    vec4 s1 = floor(b1) * 2.0 + 1.0;
    vec4 sh = -step(h, vec4(0.0));

    vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
    vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;

    vec3 p0 = vec3(a0.xy, h.x);
    vec3 p1 = vec3(a0.zw, h.y);
    vec3 p2 = vec3(a1.xy, h.z);
    vec3 p3 = vec3(a1.zw, h.w);

    vec4 norm = invSqrt4(vec4(dot(p0,p0), dot(p1,p1), dot(p2,p2), dot(p3,p3)));
    p0 *= norm.x;
    p1 *= norm.y;
    p2 *= norm.z;
    p3 *= norm.w;

    vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
    m = m * m;
    return 42.0 * dot(m * m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
  }

  float radialOffset(vec3 basePos) {
    vec3 dir = normalize(basePos);

    float waveCrest = sin(dir.y * 8.5 - uTime * 6.5 + uBeat * 3.2) * (0.02 + uBeat * 0.075);
    float shockBand = exp(-pow((dir.y - sin(uTime * 2.1) * 0.42) * 4.4, 2.0)) * (uSub * 0.13 + uBeat * 0.21);
    float bassPush = (uSub * 0.13 + uBeat * 0.18 + waveCrest + shockBand) * uBassPunch;

    vec3 domainWarp = vec3(
      simplex3(dir * 1.8 + vec3(0.0, uTime * 0.42, -uTime * 0.34)),
      simplex3(dir * 1.8 + vec3(3.7, -uTime * 0.38, uTime * 0.46)),
      simplex3(dir * 1.8 + vec3(-2.4, uTime * 0.35, uTime * 0.4))
    ) * (0.25 + uLowMid * 0.5 + uHighMid * 0.45);

    vec3 wDir = normalize(dir + domainWarp * 0.34);
    float nVal = simplex3(wDir * (2.35 + uHighMid * 1.45) + vec3(uTime * 0.52, -uTime * 0.68, uTime * 0.44));
    float midWave = sin(wDir.x * 10.5 + wDir.z * 8.5 - uTime * 4.6 + nVal * 2.4) * (0.035 + uLowMid * 0.065 + uHighMid * 0.085);
    float sculpt = (nVal * (0.065 + uLowMid * 0.085 + uHighMid * 0.13) + midWave) * uWaveSculpt;

    float trebleRipple = sin(wDir.x * 23.0 - wDir.y * 19.0 + uTime * 12.0) * cos(wDir.z * 20.0 + uTime * 9.0) * (uTreble * 0.022 + uHatBurst * 0.038);

    float hDist = distance(dir, normalize(uHoverPoint));
    float hRipple = exp(-hDist * 4.6) * sin(hDist * 25.0 - uTime * 9.5) * 0.045 * uHoverStrength;

    return bassPush + sculpt + trebleRipple + hRipple;
  }

  vec3 displacePosition(vec3 basePos) {
    vec3 dir = normalize(basePos);
    float rDisp = radialOffset(basePos);

    float shearZone = exp(-pow(dir.y * 2.35 - sin(uShearPhase) * 0.48, 2.0));
    float shearMag = (uLowMid * 0.095 + uSnare * 0.16) * shearZone * uMidShear;
    vec3 shearDir = normalize(vec3(cos(uShearPhase), 0.16 * sin(uShearPhase), sin(uShearPhase)));

    return basePos + dir * rDisp + shearDir * shearMag;
  }

  void main() {
    vLocalPos = position;
    vec3 dir = normalize(position);

    float rDisp = radialOffset(position);
    vec3 finalLocal = displacePosition(position);

    vec3 refAxis = abs(dir.y) < 0.92 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    vec3 tangent = normalize(cross(refAxis, dir));
    vec3 bitangent = cross(dir, tangent);
    float eps = 0.0065;

    vec3 pT = displacePosition(normalize(position + tangent * eps) * length(position));
    vec3 pB = displacePosition(normalize(position + bitangent * eps) * length(position));
    vec3 calcNormal = normalize(cross(pT - finalLocal, pB - finalLocal));
    if (dot(calcNormal, dir) < 0.0) {
      calcNormal = -calcNormal;
    }

    float shearZone = exp(-pow(dir.y * 2.35 - sin(uShearPhase) * 0.48, 2.0));
    float nSample = simplex3(dir * 2.35 + vec3(uTime * 0.52, -uTime * 0.68, uTime * 0.44));

    vDisplacement = rDisp;
    vShear = clamp(shearZone * (uLowMid + uSnare * 1.3), 0.0, 1.5);
    vCrest = clamp(abs(rDisp) * 5.2 + max(nSample, 0.0) * 0.5 + uBeat * 0.38 + uSnare * 0.32, 0.0, 1.5);

    vec4 mvPosition = modelViewMatrix * vec4(finalLocal, 1.0);
    vViewPosition = -mvPosition.xyz;
    vNormal = normalize(normalMatrix * calcNormal);

    gl_Position = projectionMatrix * mvPosition;
  }
`;

export const OrbFS = `#extension GL_OES_standard_derivatives : enable

  #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
  #else
    precision mediump float;
  #endif

  uniform float uTime;
  uniform float uSub;
  uniform float uLowMid;
  uniform float uHighMid;
  uniform float uTreble;
  uniform float uBeat;
  uniform float uSnare;
  uniform float uHatBurst;
  uniform float uDensity;
  uniform float uAperture;
  uniform float uChromatic;
  uniform float uWaveSculpt;

  varying vec3 vNormal;
  varying vec3 vViewPosition;
  varying vec3 vLocalPos;
  varying float vDisplacement;
  varying float vCrest;
  varying float vShear;

  mat2 rotMat(float a) {
    float c = cos(a);
    float s = sin(a);
    return mat2(c, -s, s, c);
  }

  float wovenHalftone(
    vec3 localP,
    float density,
    float baseAperture,
    float modAmount,
    float warpAmount,
    float phase,
    float gridAngle
  ) {
    vec3 n = normalize(localP);
    float theta = atan(n.z, n.x);
    float phi = acos(clamp(n.y, -1.0, 1.0));

    float sinPhi = max(sin(phi), 0.22);
    vec2 uvGrid = vec2(theta * density * 0.5 * sinPhi, phi * density);
    vec2 rotated = rotMat(gridAngle) * uvGrid;

    float waveWarp = sin(rotated.x * 0.24 + phase) * cos(rotated.y * 0.24 - phase * 0.8);
    rotated.x += sin(rotated.y * 0.22 + phase) * 0.22 * modAmount + waveWarp * warpAmount * 0.35;
    rotated.y += cos(rotated.x * 0.22 - phase) * 0.18 * modAmount - waveWarp * warpAmount * 0.28;

    float rowIdx = floor(rotated.y);
    float stagger = mod(rowIdx, 2.0) * 0.5;
    vec2 cell = vec2(fract(rotated.x + stagger) - 0.5, fract(rotated.y) - 0.5);

    float dist = length(cell);
    float dotRadius = clamp(baseAperture + modAmount * 0.105, 0.065, 0.485);

    float screenDeriv = clamp(length(vec2(dFdx(dist), dFdy(dist))), 0.002, 0.06);
    float aaEdge = screenDeriv * 1.15 + 0.013;

    float primaryDot = smoothstep(dotRadius - aaEdge, dotRadius + aaEdge, dist);

    float secAngle = gridAngle + 0.34 + uHighMid * 0.42 + uBeat * 0.26;
    vec2 secCoord = rotMat(secAngle) * (uvGrid * (1.032 + uLowMid * 0.035));
    float secRow = floor(secCoord.y);
    vec2 secCell = vec2(fract(secCoord.x + mod(secRow, 2.0) * 0.5) - 0.5, fract(secCoord.y) - 0.5);
    float secDist = length(secCell);
    float secRadius = clamp(dotRadius * 0.86 + (uHighMid + uBeat) * 0.04, 0.06, 0.45);
    float secDot = smoothstep(secRadius - aaEdge, secRadius + aaEdge, secDist);

    float moireWeight = clamp(0.24 + uHighMid * 0.34 + uBeat * 0.28 + uSnare * 0.18, 0.2, 0.84);
    return mix(primaryDot, min(primaryDot, 0.55 + 0.45 * secDot), moireWeight);
  }

  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(vViewPosition);

    float ndotv = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = 1.0 - ndotv;

    float lightSweep = sin(uTime * 1.3 + uHighMid * 1.9) * 7.5 + uBeat * 4.0;
    float angleRad = radians(-8.0 + lightSweep);
    vec3 keyLight = normalize(vec3(cos(angleRad) * 0.65, sin(angleRad) * 0.45, 0.76));
    float rawDiff = dot(N, keyLight);

    float leftShadowMask = smoothstep(-0.65, 0.45, N.x);
    float diffuse = smoothstep(-0.32, 0.68, rawDiff) * mix(0.20, 1.0, leftShadowMask);
    float specHighlight = smoothstep(0.14, 0.92, rawDiff) * (0.24 + uBeat * 0.14) * leftShadowMask;

    float luma = clamp(0.08 + diffuse * 0.78 + specHighlight * 0.4, 0.0, 1.0);
    float dispMod = clamp(vDisplacement * 2.4 + vCrest * 0.42, -0.35, 1.1);
    float trebleMod = uTreble * 0.72 + uHatBurst * 0.82 + uBeat * 0.35;
    float apertureMod = luma * 0.42 + dispMod * 0.55 + trebleMod + (uLowMid + uHighMid) * 0.3;

    float caAmount = uChromatic * (0.008 + pow(fresnel, 2.0) * 0.042 + uTreble * 0.044 + uHatBurst * 0.046);
    vec3 caShift = vec3(caAmount, -caAmount * 0.72, caAmount * 0.58);

    float baseAngle = 0.785398 + sin(uTime * 0.38) * 0.07;
    float phase = uTime * (1.12 + uHighMid * 3.0 + uTreble * 2.1);

    float maskR = wovenHalftone(vLocalPos + caShift, uDensity, uAperture, apertureMod + caAmount * 1.8, uWaveSculpt, phase, baseAngle + caAmount * 0.9);
    float maskG = wovenHalftone(vLocalPos, uDensity, uAperture, apertureMod, uWaveSculpt, phase, baseAngle);
    float maskB = wovenHalftone(vLocalPos - caShift, uDensity, uAperture, apertureMod - caAmount * 1.8, uWaveSculpt, phase, baseAngle - caAmount * 0.9);

    vec3 halftoneRGB = vec3(maskR, maskG, maskB);
    float shimmer = smoothstep(0.05, 0.85, rawDiff) * (uTreble * 0.18 + uHatBurst * 0.3) * (0.65 + 0.35 * sin(vLocalPos.y * 40.0 + uTime * 15.0));
    float brightness = (0.04 + diffuse * 0.92 + specHighlight + shimmer) * (1.0 + uSub * 0.14 + uBeat * 0.14);

    vec3 silverTint = mix(vec3(0.83, 0.89, 0.96), vec3(1.0, 1.0, 1.0), diffuse);
    vec3 surfaceCol = halftoneRGB * brightness * silverTint;

    float rimBand = smoothstep(0.50, 0.95, fresnel) * smoothstep(0.998, 0.90, fresnel);
    float edgeGlow = pow(fresnel, 3.5) * smoothstep(1.0, 0.92, fresnel);
    float polarAngle = atan(N.y, N.x);
    float rightBias = smoothstep(-0.45, 0.75, N.x);
    float upperRightArc = exp(-pow((polarAngle - 0.82) * 1.55, 2.0));
    float lowerRightArc = exp(-pow((polarAngle + 0.88) * 1.55, 2.0));
    float arcMask = clamp(upperRightArc + lowerRightArc + rightBias * 0.35 + (uSub + uHighMid + uTreble + uBeat + uHatBurst) * 0.24, 0.0, 1.8);

    float specPhase = sin(polarAngle * 3.0 + uTime * 2.1 + uTreble * 4.5 + uHatBurst * 2.2) * 0.5 + 0.5;
    vec3 emerald = vec3(0.10, 0.98, 0.46);
    vec3 cyan    = vec3(0.06, 0.85, 1.00);
    vec3 violet  = vec3(0.56, 0.28, 1.00);
    vec3 magenta = vec3(0.96, 0.20, 0.72);

    vec3 dispCol = mix(emerald, cyan, smoothstep(0.60, 0.85, fresnel));
    dispCol = mix(dispCol, violet, smoothstep(0.78, 0.93, fresnel) * (0.4 + 0.6 * specPhase));
    dispCol = mix(dispCol, magenta, smoothstep(0.87, 0.99, fresnel) * clamp(uTreble * 1.35 + uHatBurst * 0.95, 0.0, 1.0));

    float rimScale = uChromatic * (0.9 + uTreble * 1.9 + uHatBurst * 1.45 + uHighMid * 0.45);
    vec3 rimCol = dispCol * (rimBand * 0.78 + edgeGlow * 1.42) * arcMask * rimScale * mix(0.45, 1.0, maskG);

    float crestAccent = clamp(vShear * 0.42 + (vCrest - 0.82) * 0.35, 0.0, 0.65) * 0.18 * uChromatic;
    vec3 accentCol = mix(cyan, emerald, specPhase) * crestAccent;

    vec3 finalCol = (surfaceCol + rimCol + accentCol) * smoothstep(0.0, 0.035, ndotv);
    gl_FragColor = vec4(finalCol, 1.0);
  }
`;

export const SpikeVS = `
  precision highp float;
  attribute vec3 position;
  uniform mat4 modelViewMatrix;
  uniform mat4 projectionMatrix;
  uniform mat3 normalMatrix;

  uniform float uTime;
  uniform float uSub;
  uniform float uLowMid;
  uniform float uHighMid;
  uniform float uTreble;
  uniform float uBeat;
  uniform float uSnare;
  uniform float uHatBurst;
  uniform float uBassPunch;
  uniform float uMidShear;
  uniform float uWaveSculpt;
  uniform float uSpikeGain;
  uniform float uShearPhase;
  uniform vec3 uHoverPoint;
  uniform float uHoverStrength;

  varying vec3 vNormal;
  varying vec3 vViewPosition;
  varying vec3 vLocalPos;
  varying float vDisplacement;
  varying float vRidge;
  varying float vCoreDist;

  vec3 m289v3(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec4 m289v4(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec4 perm4(vec4 x) { return m289v4(((x * 34.0) + 1.0) * x); }
  vec4 invSqrt4(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

  float simplex3(vec3 v) {
    const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
    const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);

    vec3 i  = floor(v + dot(v, C.yyy));
    vec3 x0 = v - i + dot(i, C.xxx);

    vec3 g = step(x0.yzx, x0.xyz);
    vec3 l = 1.0 - g;
    vec3 i1 = min(g.xyz, l.zxy);
    vec3 i2 = max(g.xyz, l.zxy);

    vec3 x1 = x0 - i1 + C.xxx;
    vec3 x2 = x0 - i2 + C.yyy;
    vec3 x3 = x0 - D.yyy;

    i = m289v3(i);
    vec4 p = perm4(perm4(perm4(
              i.z + vec4(0.0, i1.z, i2.z, 1.0))
            + i.y + vec4(0.0, i1.y, i2.y, 1.0))
            + i.x + vec4(0.0, i1.x, i2.x, 1.0));

    float n_ = 0.142857142857;
    vec3 ns = n_ * D.wyz - D.xzx;

    vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
    vec4 x_ = floor(j * ns.z);
    vec4 y_ = floor(j - 7.0 * x_);

    vec4 x = x_ * ns.x + ns.yyyy;
    vec4 y = y_ * ns.x + ns.yyyy;
    vec4 h = 1.0 - abs(x) - abs(y);

    vec4 b0 = vec4(x.xy, y.xy);
    vec4 b1 = vec4(x.zw, y.zw);

    vec4 s0 = floor(b0) * 2.0 + 1.0;
    vec4 s1 = floor(b1) * 2.0 + 1.0;
    vec4 sh = -step(h, vec4(0.0));

    vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
    vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;

    vec3 p0 = vec3(a0.xy, h.x);
    vec3 p1 = vec3(a0.zw, h.y);
    vec3 p2 = vec3(a1.xy, h.z);
    vec3 p3 = vec3(a1.zw, h.w);

    vec4 norm = invSqrt4(vec4(dot(p0,p0), dot(p1,p1), dot(p2,p2), dot(p3,p3)));
    p0 *= norm.x;
    p1 *= norm.y;
    p2 *= norm.z;
    p3 *= norm.w;

    vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
    m = m * m;
    return 42.0 * dot(m * m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
  }

  float ridgedFacet(vec3 p) {
    float n = abs(simplex3(p));
    float ridge = pow(clamp(1.0 - n, 0.0, 1.0), 2.35);
    float facet = abs(sin(p.x * 11.0 + p.y * 9.0) * cos(p.z * 11.0 - p.x * 7.0));
    return mix(ridge, pow(facet, 1.65), 0.36);
  }

  float spikeHeight(vec3 basePos) {
    vec3 dir = normalize(basePos);
    float tFlow = uTime * 1.45;

    vec3 q = dir * (2.6 + uWaveSculpt * 1.15) + vec3(tFlow * 0.45, -tFlow * 0.38, tFlow * 0.52);
    float r1 = ridgedFacet(q);
    float r2 = ridgedFacet(q * 2.15 + vec3(4.2, -2.8, 1.9));
    float r3 = ridgedFacet(q * 4.35 - vec3(1.7, 3.3, -2.6));

    // Crystalline radial spike needles
    float spikeField = pow(max(0.0, simplex3(dir * 7.5 + vec3(0.0, tFlow * 0.9, -tFlow * 0.7))), 2.2);
    float radialFan = pow(max(0.0, sin(dir.x * 15.0 + dir.y * 12.0 - tFlow * 3.4) * cos(dir.z * 14.0 + tFlow * 2.8)), 3.0);

    // Central spine ridge feature across front hemisphere
    float spineAngle = atan(dir.y, dir.x) - 0.72;
    float centralSpine = exp(-pow(spineAngle * 3.4, 2.0)) * smoothstep(0.15, 0.95, dir.z) * (0.42 + uHighMid * 0.45 + uSnare * 0.35);

    float audioDrive = (0.28 + uSub * 0.58 + uLowMid * 0.45 + uHighMid * 0.52 + uTreble * 0.36 + uBeat * 0.48 + uHatBurst * 0.34) * uSpikeGain;
    float h = (r1 * 0.46 + r2 * 0.30 + r3 * 0.14 + spikeField * 0.24 + radialFan * 0.18 + centralSpine) * audioDrive;

    float hDist = distance(dir, normalize(uHoverPoint));
    float hSpike = exp(-hDist * 4.2) * (0.5 + 0.5 * cos(hDist * 28.0 - uTime * 11.0)) * 0.14 * uHoverStrength;

    return h * (0.7 + 0.3 * uBassPunch) + hSpike;
  }

  vec3 displaceSpike(vec3 basePos) {
    vec3 dir = normalize(basePos);
    float disp = spikeHeight(basePos);
    float shearBand = exp(-pow((dir.y - sin(uShearPhase) * 0.35) * 2.6, 2.0));
    vec3 shearVec = normalize(vec3(cos(uShearPhase), 0.2 * sin(uShearPhase), sin(uShearPhase))) * shearBand * (uLowMid * 0.08 + uSnare * 0.12) * uMidShear;
    return basePos + dir * disp + shearVec;
  }

  void main() {
    vLocalPos = position;
    vec3 dir = normalize(position);

    float disp = spikeHeight(position);
    vec3 finalPos = displaceSpike(position);

    // Compute sharp crystalline facet normal using finite differences
    vec3 refAxis = abs(dir.y) < 0.92 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
    vec3 tangent = normalize(cross(refAxis, dir));
    vec3 bitangent = cross(dir, tangent);
    float eps = 0.0055;

    vec3 pT = displaceSpike(normalize(position + tangent * eps) * length(position));
    vec3 pB = displaceSpike(normalize(position + bitangent * eps) * length(position));
    vec3 facetN = normalize(cross(pT - finalPos, pB - finalPos));
    if (dot(facetN, dir) < 0.0) {
      facetN = -facetN;
    }

    float ridgeVal = ridgedFacet(dir * 3.4 + vec3(uTime * 0.55));
    float radialFromCentre = length(dir.xy);

    vDisplacement = disp;
    vRidge = clamp(ridgeVal * 0.75 + disp * 1.45, 0.0, 1.5);
    vCoreDist = clamp(radialFromCentre * 0.72 + disp * 0.85, 0.0, 1.4);

    vec4 mvPosition = modelViewMatrix * vec4(finalPos, 1.0);
    vViewPosition = -mvPosition.xyz;
    vNormal = normalize(normalMatrix * facetN);

    gl_Position = projectionMatrix * mvPosition;
  }
`;

export const SpikeFS = `#extension GL_OES_standard_derivatives : enable

  #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
  #else
    precision mediump float;
  #endif

  uniform float uTime;
  uniform float uSub;
  uniform float uLowMid;
  uniform float uHighMid;
  uniform float uTreble;
  uniform float uBeat;
  uniform float uSnare;
  uniform float uHatBurst;
  uniform float uDensity;
  uniform float uAperture;
  uniform float uChromatic;
  uniform float uWaveSculpt;

  varying vec3 vNormal;
  varying vec3 vViewPosition;
  varying vec3 vLocalPos;
  varying float vDisplacement;
  varying float vRidge;
  varying float vCoreDist;

  mat2 rot2(float a) {
    float c = cos(a);
    float s = sin(a);
    return mat2(c, -s, s, c);
  }

  float spikeHalftoneMask(vec3 p, float density, float aperture, float modAmt, float angle) {
    vec3 n = normalize(p);
    float theta = atan(n.z, n.x);
    float phi = acos(clamp(n.y, -1.0, 1.0));
    float sinPhi = max(sin(phi), 0.22);

    vec2 grid = rot2(angle) * vec2(theta * density * 0.5 * sinPhi, phi * density);
    float row = floor(grid.y);
    vec2 cell = vec2(fract(grid.x + mod(row, 2.0) * 0.5) - 0.5, fract(grid.y) - 0.5);
    float d = length(cell);
    float r = clamp(aperture * 0.82 + modAmt * 0.11, 0.05, 0.45);
    float fw = clamp(length(vec2(dFdx(d), dFdy(d))), 0.002, 0.05) + 0.012;
    return smoothstep(r - fw, r + fw, d);
  }

  void main() {
    vec3 N = normalize(vNormal);
    vec3 V = normalize(vViewPosition);
    float ndotv = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = 1.0 - ndotv;

    vec3 lightDir = normalize(vec3(0.35, 0.55, 0.76));
    float facetLight = clamp(dot(N, lightDir) * 0.5 + 0.5, 0.0, 1.0);
    float crestBoost = clamp(vRidge * 0.65 + vDisplacement * 1.15, 0.0, 1.35);

    // Spectral palette: warm crimson/coral/orange central ridges & peaks ->
    // yellow-chartreuse mid-slopes -> emerald-cyan transition -> violet-cobalt-magenta outer spikes
    vec3 crimsonCoral = vec3(0.96, 0.16, 0.34);
    vec3 warmOrange   = vec3(1.00, 0.44, 0.08);
    vec3 chartreuse   = vec3(0.84, 0.96, 0.14);
    vec3 emeraldCyan  = vec3(0.06, 0.92, 0.68);
    vec3 cobaltViolet = vec3(0.36, 0.22, 0.96);
    vec3 outerMagenta = vec3(0.88, 0.14, 0.68);

    float band = clamp(vCoreDist * 0.85 - crestBoost * 0.28 + fresnel * 0.35 + sin(uTime * 1.2 + vLocalPos.y * 4.0) * 0.06, 0.0, 1.0);

    vec3 col = mix(warmOrange, crimsonCoral, smoothstep(0.0, 0.26, band) * (0.45 + 0.55 * crestBoost));
    col = mix(col, chartreuse, smoothstep(0.24, 0.50, band));
    col = mix(col, emeraldCyan, smoothstep(0.48, 0.72, band));
    col = mix(col, cobaltViolet, smoothstep(0.70, 0.90, band));
    col = mix(col, outerMagenta, smoothstep(0.86, 1.0, band) * clamp(0.45 + uTreble * 0.7 + uHatBurst * 0.5, 0.0, 1.0));

    // Woven micro-dot / crystalline grid modulation
    float phase = uTime * (1.3 + uHighMid * 2.5 + uTreble * 2.0);
    float modAmt = crestBoost * 0.55 + uTreble * 0.5 + uHatBurst * 0.6 + uBeat * 0.35;
    float hMask = spikeHalftoneMask(vLocalPos, uDensity * 0.85, uAperture, modAmt, 0.65 + sin(uTime * 0.4) * 0.15);

    // Chromatic dispersion accent along sharp ridge edges and outer spikes
    float edgeSpec = pow(fresnel, 2.2) * (0.55 + uChromatic * 0.65 + uTreble * 0.75 + uHatBurst * 0.6);
    vec3 specShift = mix(emeraldCyan, outerMagenta, 0.5 + 0.5 * sin(phase + vLocalPos.x * 8.0));

    float shade = (0.36 + facetLight * 0.72 + crestBoost * 0.35) * (1.0 + uSub * 0.18 + uBeat * 0.22);
    float gridMix = mix(0.62, 1.0, hMask);
    vec3 finalCol = (col * shade * gridMix + specShift * edgeSpec * 0.55) * smoothstep(0.0, 0.03, ndotv);

    gl_FragColor = vec4(finalCol, 1.0);
  }
`;
