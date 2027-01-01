/**
 * Liquid Chrome GLSL — raymarched smooth-union tapered capsules packed into a
 * 16-bit RGBA data texture, with the blendable studio HDRI (obsidian flags,
 * softbox strips and rim kickers dialled by the Light Wrap control), tetra
 * normals, 4-tap AO, a second bounce, Fresnel rim and specular crescents.
 * Extracted verbatim from the original studio shader so the mercury shading
 * matches the source engine exactly.
 */
export const CHROME_VERT_SRC = `
    attribute vec2 aPos;
    varying vec2 vUv;
    void main() {
      vUv = aPos * 0.5 + 0.5;
      gl_Position = vec4(aPos, 0.0, 1.0);
    }
  `;
export const CHROME_FRAG_SRC = `
    precision highp float;
    varying vec2 vUv;

    uniform vec2 uRes;
    uniform sampler2D uSegTex;
    uniform int uSegCount;
    uniform vec3 uBoxMin;
    uniform vec3 uBoxMax;
    uniform float uFloorY;
    uniform float uSmoothK;
    uniform float uContrast;
    uniform float uLightWrap;
    uniform float uYaw;
    uniform float uPitch;
    uniform float uTime;
    uniform float uInvert;
    uniform float uShowBase;
    uniform float uShowShadow;
    uniform float uShowHero;
    uniform float uShowSpec;
    uniform float uBeat;

    float decode16(vec2 rg, float mn, float mx) {
      float v = (rg.x * 255.0 * 256.0 + rg.y * 255.0) / 65535.0;
      return mix(mn, mx, v);
    }

    float smin(float a, float b, float k) {
      float h = max(k - abs(a - b), 0.0) / max(k, 0.0001);
      return min(a, b) - h * h * k * 0.25;
    }

    float sdTaperedCapsule(vec3 p, vec3 a, vec3 b, float ra, float rb) {
      vec3 ba = b - a;
      float l2 = dot(ba, ba);
      if (l2 < 0.000001) return length(p - a) - max(ra, rb);
      float h = clamp(dot(p - a, ba) / l2, 0.0, 1.0);
      return length(p - a - ba * h) - mix(ra, rb, h);
    }

    float mapScene(vec3 p) {
      // Oblate gravity-settled mercury cross-section (slightly flattened Z dome instead of round pipes)
      vec3 q = vec3(p.x, p.y, p.z * 1.42);
      float dScene = 100.0;
      float dStroke = 100.0;
      float invW = 1.0 / 256.0;
      for (int i = 0; i < 256; i++) {
        if (i >= uSegCount) break;
        float u = (float(i) + 0.5) * invW;
        vec4 r0 = texture2D(uSegTex, vec2(u, 0.125));
        vec4 r1 = texture2D(uSegTex, vec2(u, 0.375));
        vec4 r2 = texture2D(uSegTex, vec2(u, 0.625));
        vec4 r3 = texture2D(uSegTex, vec2(u, 0.875));

        vec3 a = vec3(
          decode16(r0.rg, -2.8, 2.8),
          decode16(r0.ba, -2.8, 2.8),
          decode16(r1.rg, -1.2, 1.2)
        );
        float ra = decode16(r1.ba, 0.0, 0.45);
        vec3 b = vec3(
          decode16(r2.rg, -2.8, 2.8),
          decode16(r2.ba, -2.8, 2.8),
          decode16(r3.rg, -1.2, 1.2)
        );
        // Unpack rB (upper 15 bits) and isNewStroke flag (LSB)
        float rawRB = r3.b * 255.0 * 256.0 + r3.a * 255.0;
        float isNew = mod(floor(rawRB + 0.5), 2.0);
        float rb = mix(0.0, 0.45, floor(rawRB * 0.5 + 0.001) / 32767.0);

        float di = sdTaperedCapsule(q, a, b, ra, rb);
        if (isNew > 0.5 && i > 0) {
          dScene = smin(dScene, dStroke, uSmoothK);
          dStroke = di;
        } else {
          dStroke = min(dStroke, di);
        }
      }
      dScene = smin(dScene, dStroke, uSmoothK);
      // Silky low-frequency 3D sinusoidal/gyroid surface-tension undulation (breaks CAD pipe perfection)
      float ripple = sin(q.x * 5.2 + q.z * 2.8) * cos(q.y * 4.4 - q.x * 2.2) * 0.0068
                   + sin(q.x * 9.5 - q.y * 7.2 + q.z * 3.1) * 0.0024;
      return (dScene + ripple) * 0.70;
    }

    vec3 calcNormal(vec3 p) {
      const float e = 0.0050;
      vec2 k = vec2(1.0, -1.0);
      return normalize(
        k.xyy * mapScene(p + k.xyy * e) +
        k.yyx * mapScene(p + k.yyx * e) +
        k.yxy * mapScene(p + k.yxy * e) +
        k.xxx * mapScene(p + k.xxx * e)
      );
    }

    float calcAO(vec3 p, vec3 n) {
      float occ = 0.0;
      float sca = 1.0;
      for (int i = 0; i < 4; i++) {
        float h = 0.025 + 0.055 * float(i);
        float d = mapScene(p + h * n);
        occ += (h - d) * sca;
        sca *= 0.68;
      }
      return clamp(1.0 - mix(2.9, 2.35, uLightWrap) * occ, mix(0.06, 0.18, uLightWrap), 1.0);
    }

    vec2 intersectAABB(vec3 ro, vec3 rd, vec3 bmin, vec3 bmax) {
      vec3 invD = 1.0 / (rd + vec3(0.000001));
      vec3 t0s = (bmin - ro) * invD;
      vec3 t1s = (bmax - ro) * invD;
      vec3 tmin = min(t0s, t1s);
      vec3 tmax = max(t0s, t1s);
      float tn = max(max(tmin.x, tmin.y), tmin.z);
      float tf = min(min(tmax.x, tmax.y), tmax.z);
      return vec2(tn, tf);
    }

    float acesTone(float x) {
      float v = max(0.0, x);
      return clamp((v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14), 0.0, 1.0);
    }

    // Blendable Studio HDRI: uLightWrap smoothly dials between
    // 0.00 = v11 moody overhead obsidian-contrast chrome
    // 1.00 = v12 full all-around 360° wrap-around studio light dome
    float studioHDRI(vec3 rd) {
      float w = clamp(uLightWrap, 0.0, 1.0);
      vec3 rn = normalize(rd);
      float flow = uTime * 0.38;
      float rot = sin(flow) * mix(0.13, 0.18, w);
      float gx = rn.x * cos(rot) - rn.z * sin(rot);
      float gz = rn.x * sin(rot) + rn.z * cos(rot);
      float gy = rn.y;

      // Base silver dome luminance
      float lum = mix(0.34, 0.48, w);

      // Obsidian negative-fill flags: blend v11 deep slabs -> v12 sleek narrow ribbons
      float diag11 = gx * 0.58 - gy * 0.82;
      float obs11 = (1.0 - smoothstep(0.16, 0.28, abs(diag11 - 0.10))) * 0.97;
      float obsSide11 = (1.0 - smoothstep(0.12, 0.22, abs(gx + 0.68 + gy * 0.35))) * 0.88;
      float mask11 = (1.0 - obs11) * (1.0 - obsSide11);

      float diagA = gx * 0.62 - gy * 0.78;
      float obsA = (1.0 - smoothstep(0.055, 0.115, abs(diagA - 0.08))) * 0.92;
      float diagB = gx * 0.48 + gy * 0.88 + gz * 0.20;
      float obsB = (1.0 - smoothstep(0.045, 0.095, abs(diagB + 0.26))) * 0.86;
      float mask12 = (1.0 - obsA) * (1.0 - obsB);

      lum *= mix(mask11, mask12, w);

      // 1. Overhead canopy softbox strip (+Y)
      float dTop11 = length(vec2((gx + 0.18) * 0.82, (gy - 0.62) * 1.35));
      float sbTop11 = (1.0 - smoothstep(0.24, 0.39, dTop11)) * (4.4 + uBeat * 0.80);
      float dTop12 = length(vec2((gx + 0.12) * 0.74, (gy - 0.64) * 1.32));
      float sbTop12 = (1.0 - smoothstep(0.24, 0.40, dTop12)) * (3.9 + uBeat * 0.75);
      float sbTop = mix(sbTop11, sbTop12, w);

      // 2. Lower studio floor-bounce light strip (-Y)
      float dBot11 = length(vec2((gx - 0.10) * 0.78, (gy + 0.74) * 1.60));
      float sbBot11 = (1.0 - smoothstep(0.28, 0.45, dBot11)) * 1.55;
      float dBot12 = length(vec2((gx - 0.04) * 0.70, (gy + 0.62) * 1.30));
      float sbBot12 = (1.0 - smoothstep(0.24, 0.42, dBot12)) * (3.2 + uBeat * 0.45);
      float sbBot = mix(sbBot11, sbBot12, w);

      // 3. Left & right wrap-around vertical softboxes (-X and +X)
      float dLeft11 = length(vec2((gx + 0.54) * 2.55, (gy - 0.08) * 0.84));
      float sbLeft11 = (1.0 - smoothstep(0.22, 0.38, dLeft11)) * 3.4;
      float dLeft12 = length(vec2((gx + 0.62) * 2.20, (gy - 0.04) * 0.72));
      float sbLeft12 = (1.0 - smoothstep(0.22, 0.39, dLeft12)) * 3.3;
      float sbLeft = mix(sbLeft11, sbLeft12, w);

      float dRight11 = length(vec2((gx - 0.70) * 2.75, (gy - 0.22) * 0.96));
      float sbRight11 = (1.0 - smoothstep(0.24, 0.40, dRight11)) * 2.35;
      float dRight12 = length(vec2((gx - 0.62) * 2.20, (gy + 0.04) * 0.72));
      float sbRight12 = (1.0 - smoothstep(0.22, 0.39, dRight12)) * 3.1;
      float sbRight = mix(sbRight11, sbRight12, w);

      // 4. Front-left, front-right, and rear/grazing rim kicker strips (+Z / -Z wrap, scaled by w)
      float dFrontL = length(vec2(gx + 0.36, gy - 0.18));
      float sbFrontL = (1.0 - smoothstep(0.18, 0.34, dFrontL)) * smoothstep(-0.15, 0.45, gz) * 2.3 * w;

      float dFrontR = length(vec2(gx - 0.36, gy + 0.22));
      float sbFrontR = (1.0 - smoothstep(0.18, 0.34, dFrontR)) * smoothstep(-0.15, 0.45, gz) * 2.1 * w;

      float dRear = abs(abs(gy) - 0.14);
      float sbRear = (1.0 - smoothstep(0.08, 0.22, dRear)) * smoothstep(0.10, -0.55, gz) * 2.0 * w;

      // Pinpoint studio catchlights
      vec3 keyDir = normalize(vec3(-0.34, 0.66, 0.67));
      vec3 fillDir = normalize(vec3(0.42, -0.54, 0.72));
      float pinpoint = pow(max(dot(rn, keyDir), 0.0), 72.0) * mix(2.6, 2.4, w)
                     + pow(max(dot(rn, fillDir), 0.0), 64.0) * (1.4 * w);

      lum += (sbTop + sbBot + sbLeft + sbRight + sbFrontL + sbFrontR + sbRear + pinpoint) * uContrast;
      float mapped = acesTone(lum);
      return clamp(pow(mapped, mix(1.12, 1.04, w)), 0.0, 1.0);
    }

    void main() {
      vec2 uv = (gl_FragCoord.xy / uRes) * 2.0 - 1.0;
      float aspect = uRes.x / max(uRes.y, 1.0);
      uv.x *= aspect;

      // Orbit camera
      float camDist = 3.32;
      float cy = cos(uYaw), sy = sin(uYaw);
      float cp = cos(uPitch), sp = sin(uPitch);
      vec3 ro = vec3(sy * cp * camDist, sp * camDist, cy * cp * camDist);
      vec3 fwd = normalize(-ro);
      vec3 right = normalize(cross(fwd, vec3(0.0, 1.0, 0.0)));
      vec3 up = cross(right, fwd);
      vec3 rd = normalize(fwd + right * (uv.x * 0.48) + up * (uv.y * 0.48));

      // Ground studio backdrop + shadow alpha (composited over Base Plate / checkerboard)
      float outAlpha = 0.0;
      float shadowVal = 0.0;
      if (uShowShadow > 0.5) {
        // Signature wide, vertically flattened, velvety soft floating oval shadow
        // Anchored cleanly beneath the lettering with subtle orbit/tilt shift (never collapses!)
        vec2 suv = gl_FragCoord.xy / uRes;
        float sx = (suv.x - 0.50 + uYaw * 0.08) / 0.31;
        float sy = (suv.y - 0.155 + uPitch * 0.05) / 0.034;
        float sd2 = sx * sx + sy * sy;
        shadowVal = exp(-sd2 * 1.75) * (uInvert > 0.5 ? 0.58 : 0.38);
      }

      vec4 colOut = vec4(0.0, 0.0, 0.0, 0.0);
      if (shadowVal > 0.002) {
        // Properly premultiplied pure charcoal alpha shadow (zero white banding!)
        colOut = vec4(vec3(0.05, 0.055, 0.065) * shadowVal, shadowVal);
      }

      // Tight AABB early-out for blazing 60 FPS background pixels
      vec2 hitBox = intersectAABB(ro, rd, uBoxMin, uBoxMax);
      if (uShowHero > 0.5 && hitBox.y >= max(0.0, hitBox.x)) {
        float t = max(0.0, hitBox.x);
        float tEnd = hitBox.y;
        bool didHit = false;
        float minD = 100.0;
        float minT = t;
        vec3 p = ro;
        for (int i = 0; i < 64; i++) {
          p = ro + rd * t;
          float d = mapScene(p);
          if (d < minD) { minD = d; minT = t; }
          if (d < 0.0018) {
            didHit = true;
            break;
          }
          t += max(0.0018, d * 0.86);
          if (t > tEnd + 0.05) break;
        }

        // Zero-cost analytical sub-pixel silhouette anti-aliasing
        float pxSize = 1.15 * minT / max(uRes.y, 1.0);
        float edgeAA = didHit ? 1.0 : (1.0 - smoothstep(0.0, pxSize * 0.92, minD));

        if (didHit) {
          vec3 n = calcNormal(p);
          float ndotv = clamp(dot(-rd, n), 0.0, 1.0);
          float ao = calcAO(p, n);
          vec3 refl = reflect(rd, n);

          // Primary 360-degree studio HDRI reflection
          float c1 = studioHDRI(refl);

          // Short second-bounce self-reflection (adjacent strokes reflect in deep obsidian)
          float t2 = 0.022;
          bool hit2 = false;
          for (int j = 0; j < 14; j++) {
            vec3 p2 = p + n * 0.016 + refl * t2;
            float d2 = mapScene(p2);
            if (d2 < 0.004) { hit2 = true; break; }
            t2 += max(0.008, d2);
            if (t2 > 0.95) break;
          }
          float env = hit2 ? (c1 * 0.24) : c1;

          // Silky continuous left-to-right traveling key-light highlight across every letter
          float sweepX = -1.7 + mod(uTime * 0.65, 3.4);
          float travel = exp(-pow((p.x - sweepX) / 0.68, 2.0)) * smoothstep(mix(-0.35, -0.85, uLightWrap), mix(0.45, 0.35, uLightWrap), n.y) * (mix(0.34, 0.30, uLightWrap) + uBeat * 0.35);

          // Directional top-vs-underside studio hemisphere lighting for heavy sculptural roundness
          float hemi = mix(0.72, 0.88, uLightWrap) + mix(0.34, 0.14, uLightWrap) * n.y;

          // Unbroken dark obsidian grazing-angle Fresnel rim carving tubes cleanly off #d4d4d4
          float fres = pow(1.0 - ndotv, 3.2);
          float rimDark = clamp((ndotv - mix(0.04, 0.03, uLightWrap)) / mix(0.21, 0.18, uLightWrap), mix(0.015, 0.04, uLightWrap), 1.0);
          float chrome = (env * hemi + travel) * ao * rimDark * (0.90 + 0.22 * fres);

          // Bright white specular crescents tucked cleanly INSIDE the dark obsidian rim
          if (uShowSpec > 0.5) {
            float sp = smoothstep(0.82, 0.98, env + travel * 0.55) * smoothstep(0.28, 0.58, ndotv);
            chrome = min(1.0, chrome + sp * 0.28);
          }

          colOut = vec4(vec3(chrome), 1.0);
        } else if (edgeAA > 0.002) {
          // Properly premultiplied dark obsidian AA edge over premultiplied shadow
          vec3 rimPre = vec3(0.05) * edgeAA;
          float outA = edgeAA + colOut.a * (1.0 - edgeAA);
          vec3 outC = rimPre + colOut.rgb * (1.0 - edgeAA);
          colOut = vec4(outC, outA);
        }
      }

      gl_FragColor = colOut;
    }
  `;
