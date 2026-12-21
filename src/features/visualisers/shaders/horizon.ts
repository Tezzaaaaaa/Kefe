export const FRAGMENT = `
        precision highp float;

        uniform vec2 u_resolution;
        uniform float u_time;
        uniform float u_bass;
        uniform float u_mid;
        uniform float u_high;
        uniform float u_static;
        uniform float u_grain;

        // Exact colors sampled from the reference image
        const vec3 COLOR_PINK = vec3(0.9686, 0.8157, 0.8235); // #F7D0D2
        const vec3 COLOR_DARK = vec3(0.2118, 0.2118, 0.2118); // #363636

        // High-frequency spatial hash for tactile film stipple grain
        float hash12(vec2 p) {
          vec3 p3 = fract(vec3(p.xyx) * 0.1031);
          p3 += dot(p3, p3.yzx + 33.33);
          return fract((p3.x + p3.y) * p3.z);
        }

        // Renders a single beveled concentric wave ring matching the exact optical profile:
        // - Sharp outer edge with a tiny anti-aliased bevel feather
        // - Smooth radial decay inward toward the center
        float computeRingProfile(float r, float radius, float innerWidth, float outerFeather, float intensity) {
          // Outer edge falloff (crisp yet softly anti-aliased like the reference)
          float outerMask = 1.0 - smoothstep(radius - outerFeather * 0.35, radius + outerFeather, r);
          // Distance inward from the ring's outer crest
          float distInward = max(0.0, radius - r);
          // Smooth exponential-like power curve fading inward
          float normInward = clamp(1.0 - (distInward / max(innerWidth, 0.0001)), 0.0, 1.0);
          float innerGradient = pow(normInward, 1.85);
          return outerMask * innerGradient * intensity;
        }

        // Renders the large outermost thin boundary ring
        float computeOuterBoundaryRing(float r, float radius, float thickness) {
          float d = abs(r - radius);
          return (1.0 - smoothstep(thickness * 0.25, thickness, d)) * 0.42;
        }

        void main() {
          // Normalized pixel coordinates
          vec2 uv = gl_FragCoord.xy / u_resolution.xy;

          // Center at exact midpoint (0.5, 0.5), aspect-corrected by min(width, height)
          // so the rings preserve the exact proportions of the square reference image
          float minDim = min(u_resolution.x, u_resolution.y);
          vec2 centered = (gl_FragCoord.xy - 0.5 * u_resolution.xy) / minDim;

          // Subtle high-frequency harmonic micro-shimmer along the circumference when audio plays
          float angle = atan(centered.y, centered.x);
          float activeAmt = 1.0 - u_static;

          float highShimmer = activeAmt * u_high * 0.0035 * sin(angle * 8.0 + u_time * 6.0)
                            + activeAmt * u_high * 0.0020 * cos(angle * 16.0 - u_time * 9.0);

          float r = length(centered) + highShimmer;

          // Base reference radii (calibrated to match the 5 concentric circles in the image)
          // Ring 1: tight center circle
          // Ring 2: inner-mid shaded band
          // Ring 3: mid shaded band
          // Ring 4: outer prominent shaded band
          // Ring 5: outermost thin boundary circle grazing the top & bottom viewport edges
          float breathIdle = activeAmt * 0.0045 * sin(u_time * 1.4);
          float rippleWave = activeAmt * u_mid * 0.012;

          float r1 = 0.038 + breathIdle * 0.5 + activeAmt * (u_bass * 0.014 + sin(u_time * 3.2) * rippleWave * 0.5);
          float r2 = 0.100 + breathIdle * 0.8 + activeAmt * (u_bass * 0.024 + sin(u_time * 2.6 - 0.8) * rippleWave * 0.8);
          float r3 = 0.205 + breathIdle * 1.1 + activeAmt * (u_bass * 0.036 + sin(u_time * 2.1 - 1.6) * rippleWave * 1.0);
          float r4 = 0.352 + breathIdle * 1.4 + activeAmt * (u_bass * 0.048 + sin(u_time * 1.7 - 2.4) * rippleWave * 1.2);
          float r5 = 0.514 + breathIdle * 0.6 + activeAmt * (u_bass * 0.028);

          // Dynamic inner widths & gradient contrast driven by mid/bass frequencies
          float contrastBoost = 1.0 + activeAmt * (u_bass * 0.14 + u_mid * 0.10);
          float widthMod = 1.0 + activeAmt * (u_mid * 0.18);

          // Accumulate the 4 beveled concentric wave rings
          // Note: Outer rings have wider radial fade gradients and stronger contrast, matching the image
          float ring1 = computeRingProfile(r, r1, 0.016 * widthMod, 0.0045, clamp(0.76 * contrastBoost, 0.0, 0.96));
          float ring2 = computeRingProfile(r, r2, 0.042 * widthMod, 0.0065, clamp(0.84 * contrastBoost, 0.0, 0.98));
          float ring3 = computeRingProfile(r, r3, 0.078 * widthMod, 0.0085, clamp(0.89 * contrastBoost, 0.0, 0.99));
          float ring4 = computeRingProfile(r, r4, 0.125 * widthMod, 0.0110, clamp(0.93 * contrastBoost, 0.0, 1.00));

          // Outermost faint boundary ring
          float ring5 = computeOuterBoundaryRing(r, r5, 0.0055 + activeAmt * u_bass * 0.002);

          // Combine rings cleanly (using max/screen-like blend so inner rings sit crisply atop outer fades)
          float waveMask = max(max(ring1, ring2), max(ring3, ring4));
          waveMask = max(waveMask, ring5);

          // Exact Horizon Split at y = 0.5 (with sub-pixel crispness)
          // In WebGL gl_FragCoord.y = 0 is bottom, u_resolution.y is top.
          float horizonDist = gl_FragCoord.y - (0.5 * u_resolution.y);
          float isTopHalf = step(0.0, horizonDist);

          // Optical Inversion across the horizon:
          // Top Half (isTopHalf == 1.0): Pink background (#F7D0D2) -> Dark Charcoal shadow (#363636)
          // Bottom Half (isTopHalf == 0.0): Dark Charcoal background (#363636) -> Pink highlight (#F7D0D2)
          vec3 topColor = mix(COLOR_PINK, COLOR_DARK, waveMask);
          vec3 bottomColor = mix(COLOR_DARK, COLOR_PINK, waveMask);

          vec3 finalColor = mix(bottomColor, topColor, isTopHalf);

          // Subtle tactile film stipple grain matching the reference image's matte paper/print feel
          if (u_grain > 0.5) {
            // Static spatial grain + very subtle micro-dither when audio is active
            vec2 grainCoord = gl_FragCoord.xy + activeAmt * vec2(fract(u_time * 17.3) * 13.0, fract(u_time * 29.1) * 19.0);
            float n1 = hash12(grainCoord);
            float n2 = hash12(grainCoord + 17.42);
            float grain = (n1 + n2 - 1.0) * 0.026;
            // Slightly stronger grain in mid-tone gradient transitions just like halftone/stipple shading
            float transitionBoost = 1.0 + 1.35 * sin(waveMask * 3.14159);
            finalColor += grain * transitionBoost;
          }

          gl_FragColor = vec4(clamp(finalColor, 0.0, 1.0), 1.0);
        }`;
