/**
 * ROLLIN' barrel shaders — the KINETIC 5 studio's WebGL2 fragment engine,
 * kept verbatim: perspective cylinder mapping split at bulge 0.72 (deep
 * perspective then sphere blend), 16-slot synced-lyric atlas with crisp
 * angular luminance hierarchy (equator 100% → 58% → 26% → 12% poles),
 * band-gap anti-aliasing and beat swell. Guarded behind a Canvas2D slice
 * fallback in `kinetic5.ts` for environments without WebGL2.
 */
export const KINETIC_VERT_SRC = `#version 300 es
        in vec2 aPos;
        out vec2 vUv;
        void main() {
          vUv = aPos * 0.5 + 0.5;
          gl_Position = vec4(aPos, 0.0, 1.0);
        }
      `;

export const KINETIC_FRAG_SRC = `#version 300 es
        precision highp float;
        in vec2 vUv;
        out vec4 fragColor;

        uniform sampler2D uTexLead;
        uniform sampler2D uTexBg;
        uniform sampler2D uTexAtlas;
        uniform float uAtlasMode;
        uniform float uAtlasSlots;
        uniform vec2 uResolution;
        uniform float uPhase;
        uniform float uRows;
        uniform float uBulge;
        uniform float uTilt;
        uniform float uInvert;
        uniform float uBandGap;
        uniform float uBarrelW;
        uniform float uBarrelH;
        uniform float uAltRows;
        uniform float uHasBgImage;
        uniform float uBeatSwell;

        const float PI = 3.14159265359;

        void main() {
          float aspect = uResolution.x / max(uResolution.y, 1.0);
          vec2 p = (vUv - 0.5) * vec2(aspect, 1.0);

          float ca = cos(uTilt);
          float sa = sin(uTilt);
          p = mat2(ca, -sa, sa, ca) * p;

          float halfH = 0.5 * uBarrelH * (1.0 + uBeatSwell * 0.06);
          float halfW = halfH * 0.81 * (uBarrelW / 0.625) * (1.0 + uBeatSwell * 0.08);

          float ny = p.y / max(halfH, 0.0001);
          vec3 bgCol = mix(vec3(0.0), vec3(1.0), uInvert);
          float bgAlpha = uHasBgImage > 0.5 ? 0.0 : 1.0;

          if (abs(ny) > 1.0) {
            fragColor = vec4(bgCol, bgAlpha);
            return;
          }

          float z = sqrt(max(0.0, 1.0 - ny * ny));
          float perspScale = 1.0;
          if (uBulge <= 0.72) {
            float t = uBulge / 0.72;
            float invD = mix(0.0, 0.455, t);
            perspScale = (1.0 - invD) / max(1.0 - invD * z, 0.08);
          } else {
            float t = (uBulge - 0.72) / 0.28;
            float invD = 0.455;
            float dScale = (1.0 - invD) / max(1.0 - invD * z, 0.08);
            float sphereScale = mix(1.0, z, 0.88);
            perspScale = mix(dScale, sphereScale, smoothstep(0.0, 1.0, t));
          }

          float rowHalfW = halfW * perspScale;
          float nx = p.x / max(rowHalfW, 0.0001);
          if (abs(nx) > 1.0) {
            fragColor = vec4(bgCol, bgAlpha);
            return;
          }

          float theta = asin(clamp(ny, -0.9999, 0.9999));
          float vTotal = (theta / PI + 0.5) * uRows + uPhase;
          float rowIdx = floor(vTotal);
          float rowFrac = fract(vTotal);

          float halfGap = uBandGap * 0.5;
          float aaBand = max(fwidth(rowFrac) * 0.85, 0.002);
          float inBand = smoothstep(halfGap - aaBand, halfGap + aaBand, rowFrac)
                       * (1.0 - smoothstep(1.0 - halfGap - aaBand, 1.0 - halfGap + aaBand, rowFrac));

          float texV = (rowFrac - halfGap) / max(1.0 - uBandGap, 0.01);
          float texU = nx * 0.5 + 0.5;

          float rawMask = 0.0;
          float rowFocus = 1.0;

          if (uAtlasMode > 0.5) {
            // Map rowIdx relative to front equator center row -> atlas slot [0..uAtlasSlots-1]
            float slotFloat = rowIdx + (uAtlasSlots * 0.5) - (uRows * 0.5);
            float slotIdx = clamp(floor(slotFloat + 0.0001), 0.0, uAtlasSlots - 1.0);
            if (texV >= 0.0 && texV <= 1.0 && texU >= 0.0 && texU <= 1.0) {
              float atlasV = (slotIdx + (1.0 - texV)) / uAtlasSlots;
              rawMask = texture(uTexAtlas, vec2(texU, atlasV)).a;
            }
            // Crisp angular luminance hierarchy: 100% active equator -> 58% neighbors -> 26% -> 12% poles
            float centerRow = uRows * 0.5 + uPhase;
            float rowDist = abs((rowIdx + 0.5) - centerRow);
            if (rowDist < 0.65) rowFocus = 1.0;
            else if (rowDist < 1.65) rowFocus = mix(1.0, 0.58, smoothstep(0.65, 1.25, rowDist));
            else if (rowDist < 2.65) rowFocus = mix(0.58, 0.26, smoothstep(1.65, 2.35, rowDist));
            else rowFocus = mix(0.26, 0.12, smoothstep(2.65, 3.6, rowDist));
          } else {
            float isEven = mod(abs(rowIdx), 2.0);
            bool useBg = (uAltRows > 0.5) && (isEven > 0.5);
            if (texV >= 0.0 && texV <= 1.0 && texU >= 0.0 && texU <= 1.0) {
              rawMask = useBg
                ? texture(uTexBg, vec2(texU, 1.0 - texV)).a
                : texture(uTexLead, vec2(texU, 1.0 - texV)).a;
            }
          }

          float fw = max(fwidth(rawMask), 0.02);
          float inkMask = smoothstep(0.5 - fw * 0.68, 0.5 + fw * 0.68, rawMask) * inBand;

          vec3 fgCol = mix(vec3(1.0), vec3(0.0), uInvert);
          if (uAtlasMode > 0.5 && uInvert < 0.5) {
            fgCol *= rowFocus;
          } else if (uAtlasMode > 0.5 && uInvert > 0.5) {
            fgCol = mix(vec3(0.52), vec3(0.0), rowFocus);
          }
          vec3 finalRgb = mix(bgCol, fgCol, inkMask);

          float edgeAA = smoothstep(0.0, max(fwidth(nx) * 1.1, 0.004), 1.0 - abs(nx));
          float topAA = smoothstep(0.0, max(fwidth(ny) * 1.1, 0.004), 1.0 - abs(ny));
          float barrelMask = edgeAA * topAA;

          if (uHasBgImage > 0.5) {
            fragColor = vec4(mix(bgCol, finalRgb, barrelMask), max(inkMask, barrelMask * 0.14));
          } else {
            fragColor = vec4(mix(bgCol, finalRgb, barrelMask), 1.0);
          }
        }
      `;
