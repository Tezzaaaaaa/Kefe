/* CHROMA — reference-faithful GIF sequencer with WebGL audio deformation.
   All 60 source frames are composited locally. Spectrum mode preserves the
   reference artwork; audio adds pulse, twist, playback energy and edge light. */
(function () {
  "use strict";

  const VERTEX = `
    attribute vec2 aPosition;
    void main() { gl_Position = vec4(aPosition, 0.0, 1.0); }
  `;

  const FRAGMENT = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
      precision highp float;
    #else
      precision mediump float;
    #endif

    uniform vec2 uResolution;
    uniform sampler2D uFrame;
    uniform float uTime;
    uniform float uBass;
    uniform float uMid;
    uniform float uHigh;
    uniform float uLevel;
    uniform float uReactivity;
    uniform float uDistortion;
    uniform float uGlow;
    uniform float uPalette;
    uniform float uZoom;
    uniform float uReferenceScale;
    uniform vec2 uRotation;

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

    void main() {
      float unit = min(uResolution.x, uResolution.y);
      vec2 p = (gl_FragCoord.xy - 0.5 * uResolution.xy) / unit;
      float pulse = 1.0 + uBass * uReactivity * 0.085;
      p /= max(0.2, uZoom * pulse);
      p = rotate2d(uRotation.x * 0.30) * p;
      p.x += p.y * uRotation.y * 0.16;

      /* The reference already contains its signature twist. Only the audio and
         the user's adjustment add deformation; the default remains faithful. */
      float centre = exp(-dot(p, p) * 5.0);
      float twist = uMid * uReactivity * 0.10 + (uDistortion - 0.42) * 0.22;
      p = rotate2d(twist * centre) * p;
      p.x += sin(p.y * 15.0 + uTime * 1.4) * uMid * uReactivity * 0.004 * centre;

      vec2 uv = vec2(0.5) + vec2(p.x, -p.y) / uReferenceScale;
      vec3 source = texture2D(uFrame, uv).rgb;
      vec3 colour = colourway(source);

      if (uGlow > 0.001) {
        vec2 texel = vec2(1.0 / 500.0) * (1.0 + uGlow * 2.0);
        vec3 soft = texture2D(uFrame, uv + vec2(texel.x, 0.0)).rgb;
        soft += texture2D(uFrame, uv - vec2(texel.x, 0.0)).rgb;
        soft += texture2D(uFrame, uv + vec2(0.0, texel.y)).rgb;
        soft += texture2D(uFrame, uv - vec2(0.0, texel.y)).rgb;
        soft = colourway(soft * 0.25);
        colour += soft * uGlow * (0.10 + uHigh * uReactivity * 0.18);
      }

      colour *= 1.0 + uLevel * uReactivity * 0.10;
      colour += source * uHigh * uReactivity * 0.025;
      gl_FragColor = vec4(clamp(colour, 0.0, 1.0), 1.0);
    }
  `;

  class ChromaRenderer {
    constructor(canvas, settings, options = {}) {
      this.canvas = canvas;
      this.stage = canvas.parentElement;
      this.settings = settings;
      this.options = options;
      this.gl = null;
      this.program = null;
      this.uniforms = {};
      this.activeCanvas = canvas;
      this.fallbackContext = null;
      this.frames = [];
      this.frameIndex = -1;
      this.compositeIndex = -1;
      this.duration = 0;
      this.ready = false;
      this.time = 0;
      this.lastTime = 0;
      this.drag = { x: 0, y: 0, targetX: 0, targetY: 0 };
      this.zoom = 1;
      this.zoomTarget = 1;
      this.referenceScale = 1.38;
      this.fps = 60;
      this.frameCount = 0;
      this.fpsStarted = performance.now();
      this.reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      this.mode = "webgl";
      this.compositeCanvas = document.createElement("canvas");
      this.compositeCanvas.width = 500;
      this.compositeCanvas.height = 500;
      this.compositeContext = this.compositeCanvas.getContext("2d", { alpha: false });
      this.patchCanvas = document.createElement("canvas");
      this.patchContext = this.patchCanvas.getContext("2d");
      this.restoreFrame = null;
      this.initGL();
      if (options.interactions !== false) this.bindInteraction();
      this.load();
    }

    compile(type, source) {
      const gl = this.gl;
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        const message = gl.getShaderInfoLog(shader);
        gl.deleteShader(shader);
        throw new Error(message || "Shader compilation failed");
      }
      return shader;
    }

    initGL() {
      try {
        const gl = this.canvas.getContext("webgl", {
          alpha: false,
          antialias: false,
          depth: false,
          stencil: false,
          preserveDrawingBuffer: true,
          powerPreference: "high-performance",
        });
        if (!gl) throw new Error("WebGL is unavailable");
        this.gl = gl;
        const vertex = this.compile(gl.VERTEX_SHADER, VERTEX);
        const fragment = this.compile(gl.FRAGMENT_SHADER, FRAGMENT);
        const program = gl.createProgram();
        gl.attachShader(program, vertex);
        gl.attachShader(program, fragment);
        gl.linkProgram(program);
        gl.deleteShader(vertex);
        gl.deleteShader(fragment);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
          throw new Error(gl.getProgramInfoLog(program) || "Shader linking failed");
        }
        this.program = program;
        gl.useProgram(program);
        const buffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        const position = gl.getAttribLocation(program, "aPosition");
        gl.enableVertexAttribArray(position);
        gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
        [
          "uResolution", "uFrame", "uTime", "uBass", "uMid", "uHigh", "uLevel",
          "uReactivity", "uDistortion", "uGlow", "uPalette", "uZoom", "uReferenceScale", "uRotation",
        ].forEach((name) => { this.uniforms[name] = gl.getUniformLocation(program, name); });
        this.texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, this.texture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.uniform1i(this.uniforms.uFrame, 0);
        gl.clearColor(0, 0, 0, 1);
        this.canvas.addEventListener("webglcontextlost", (event) => {
          event.preventDefault();
          window.dispatchEvent(new CustomEvent("chroma-renderer-message", { detail: "Graphics paused. Reload to restore the renderer." }));
        });
      } catch (error) {
        console.warn("[CHROMA] Using the 2D fallback:", error.message);
        this.initFallback();
      }
    }

    initFallback() {
      this.mode = "2d";
      this.canvas.style.display = "none";
      const fallback = document.createElement("canvas");
      fallback.className = "chroma-fallback";
      fallback.setAttribute("aria-label", "Reference audio-reactive ribbon sculpture, compatibility renderer");
      this.canvas.parentElement.insertBefore(fallback, this.canvas.nextSibling);
      this.activeCanvas = fallback;
      this.fallbackContext = fallback.getContext("2d");
      window.dispatchEvent(new CustomEvent("chroma-renderer-fallback"));
    }

    async load() {
      try {
        /* Keep embedded/offline loading asynchronous so lifecycle listeners are
           registered before the ready event, just as they are with fetch(). */
        await Promise.resolve();
        if (!window.gifuct) throw new Error("The GIF sequencer did not load.");
        let buffer;
        const embeddedReference = document.getElementById("chromaReferenceData");
        if (embeddedReference) {
          const binary = window.atob(embeddedReference.textContent.trim());
          const bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
          buffer = bytes.buffer;
        } else {
          const response = await fetch("./app/chroma/chromatic-orb.gif");
          if (!response.ok) throw new Error("The reference animation could not be loaded.");
          buffer = await response.arrayBuffer();
        }
        const gif = window.gifuct.parseGIF(buffer);
        this.frames = window.gifuct.decompressFrames(gif, true);
        if (!this.frames.length) throw new Error("The reference animation has no frames.");
        let elapsed = 0;
        this.frames.forEach((frame) => {
          frame.start = elapsed;
          elapsed += Math.max(20, frame.delay || 40);
        });
        this.duration = elapsed;
        this.resetComposite();
        this.drawGIFFrame(0);
        this.uploadFrame();
        this.ready = true;
        window.dispatchEvent(new CustomEvent("chroma-renderer-ready"));
      } catch (error) {
        console.error("[CHROMA]", error);
        window.dispatchEvent(new CustomEvent("chroma-renderer-message", { detail: error.message }));
      }
    }

    resetComposite() {
      this.compositeContext.globalCompositeOperation = "source-over";
      this.compositeContext.fillStyle = "#000";
      this.compositeContext.fillRect(0, 0, 500, 500);
      this.compositeIndex = -1;
      this.restoreFrame = null;
    }

    applyGIFFrame(index) {
      const previous = this.frames[this.compositeIndex];
      if (previous) {
        if (previous.disposalType === 2) {
          const dims = previous.dims;
          this.compositeContext.fillStyle = "#000";
          this.compositeContext.fillRect(dims.left, dims.top, dims.width, dims.height);
        } else if (previous.disposalType === 3 && this.restoreFrame) {
          this.compositeContext.putImageData(this.restoreFrame, 0, 0);
          this.restoreFrame = null;
        }
      }
      const frame = this.frames[index];
      const dims = frame.dims;
      if (frame.disposalType === 3) this.restoreFrame = this.compositeContext.getImageData(0, 0, 500, 500);
      if (this.patchCanvas.width !== dims.width || this.patchCanvas.height !== dims.height) {
        this.patchCanvas.width = dims.width;
        this.patchCanvas.height = dims.height;
      }
      const image = this.patchContext.createImageData(dims.width, dims.height);
      image.data.set(frame.patch);
      this.patchContext.putImageData(image, 0, 0);
      this.compositeContext.drawImage(this.patchCanvas, dims.left, dims.top);
      this.compositeIndex = index;
    }

    drawGIFFrame(index) {
      if (index === this.compositeIndex) return false;
      if (index < this.compositeIndex || index > this.compositeIndex + 1) this.resetComposite();
      while (this.compositeIndex < index) this.applyGIFFrame(this.compositeIndex + 1);
      this.frameIndex = index;
      return true;
    }

    uploadFrame() {
      if (!this.gl || this.gl.isContextLost() || !this.texture) return;
      const gl = this.gl;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.compositeCanvas);
    }

    bindInteraction() {
      let pointer = null;
      this.stage.addEventListener("pointerdown", (event) => {
        if (event.target.closest("button, input, a")) return;
        pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, yaw: this.drag.targetX, pitch: this.drag.targetY };
        this.stage.setPointerCapture(event.pointerId);
      });
      this.stage.addEventListener("pointermove", (event) => {
        if (!pointer || pointer.id !== event.pointerId) return;
        this.drag.targetX = pointer.yaw + (event.clientX - pointer.x) * 0.008;
        this.drag.targetY = Math.max(-1.2, Math.min(1.2, pointer.pitch + (event.clientY - pointer.y) * 0.006));
      });
      const release = () => { pointer = null; };
      this.stage.addEventListener("pointerup", release);
      this.stage.addEventListener("pointercancel", release);
      this.stage.addEventListener("wheel", (event) => {
        if (event.ctrlKey) return;
        event.preventDefault();
        this.zoomTarget = Math.max(0.78, Math.min(1.65, this.zoomTarget - event.deltaY * 0.00065));
      }, { passive: false });
      this.stage.addEventListener("dblclick", (event) => {
        if (event.target.closest("button, input, a")) return;
        this.drag.targetX = 0;
        this.drag.targetY = 0;
        this.zoomTarget = 1;
      });
    }

    resize() {
      const rect = this.stage.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) return false;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.6);
      let width = Math.round(rect.width * dpr);
      let height = Math.round(rect.height * dpr);
      const maxSide = 1600;
      const largest = Math.max(width, height);
      if (largest > maxSide) {
        width = Math.round(width * maxSide / largest);
        height = Math.round(height * maxSide / largest);
      }
      const canvas = this.activeCanvas;
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      this.referenceScale = rect.width < 600 ? 1.55 : 1.38;
      if (this.gl && !this.gl.isContextLost()) this.gl.viewport(0, 0, width, height);
      return true;
    }

    uniform1f(name, value) {
      const location = this.uniforms[name];
      if (location) this.gl.uniform1f(location, value);
    }

    updateSequence(audio) {
      if (!this.ready || !this.frames.length) return;
      const milliseconds = ((this.time * 1000) % this.duration + this.duration) % this.duration;
      let index = this.frames.length - 1;
      for (let i = 0; i < this.frames.length; i += 1) {
        const frame = this.frames[i];
        if (milliseconds >= frame.start && milliseconds < frame.start + Math.max(20, frame.delay || 40)) {
          index = i;
          break;
        }
      }
      if (this.drawGIFFrame(index)) this.uploadFrame();
    }

    render(now, audio) {
      if (!this.resize()) return;
      const dt = this.lastTime ? Math.min(0.06, Math.max(0.001, (now - this.lastTime) / 1000)) : 1 / 60;
      this.lastTime = now;
      const settings = this.settings;
      const input = {
        bass: audio.active ? audio.bass : 0,
        mid: audio.active ? audio.mid : 0,
        high: audio.active ? audio.high : 0,
        level: audio.active ? audio.level : 0,
      };
      if (this.ready && settings.autoRotate) {
        const motionScale = this.reducedMotion ? 0.15 : 1;
        this.time += dt * settings.flow * motionScale * (1 + input.bass * settings.reactivity * 0.22);
      }
      const ease = 1 - Math.exp(-dt * 8);
      this.drag.x += (this.drag.targetX - this.drag.x) * ease;
      this.drag.y += (this.drag.targetY - this.drag.y) * ease;
      this.zoom += (this.zoomTarget - this.zoom) * ease;
      this.updateSequence(audio);

      if (this.mode === "webgl" && this.gl && !this.gl.isContextLost()) {
        const gl = this.gl;
        gl.clear(gl.COLOR_BUFFER_BIT);
        if (this.ready) {
          gl.useProgram(this.program);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, this.texture);
          gl.uniform2f(this.uniforms.uResolution, this.activeCanvas.width, this.activeCanvas.height);
          this.uniform1f("uTime", this.time);
          this.uniform1f("uBass", input.bass);
          this.uniform1f("uMid", input.mid);
          this.uniform1f("uHigh", input.high);
          this.uniform1f("uLevel", input.level);
          this.uniform1f("uReactivity", settings.reactivity);
          this.uniform1f("uDistortion", settings.distortion);
          this.uniform1f("uGlow", settings.glow);
          this.uniform1f("uPalette", settings.palette);
          this.uniform1f("uZoom", this.zoom);
          this.uniform1f("uReferenceScale", this.referenceScale);
          gl.uniform2f(this.uniforms.uRotation, this.drag.x, this.drag.y);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
        }
      } else if (this.fallbackContext) {
        this.drawFallback(input);
      }

      this.frameCount += 1;
      if (now - this.fpsStarted > 1000) {
        this.fps = Math.round(this.frameCount * 1000 / (now - this.fpsStarted));
        this.frameCount = 0;
        this.fpsStarted = now;
      }
    }

    drawFallback(audio) {
      const ctx = this.fallbackContext;
      const width = this.activeCanvas.width;
      const height = this.activeCanvas.height;
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, width, height);
      if (!this.ready) return;
      const size = Math.min(width, height) * this.referenceScale * this.zoom * (1 + audio.bass * this.settings.reactivity * 0.085);
      ctx.save();
      ctx.translate(width / 2, height / 2);
      ctx.rotate(this.drag.x * 0.3);
      if (this.settings.palette === 1) ctx.filter = "hue-rotate(65deg)";
      else if (this.settings.palette === 2) ctx.filter = "hue-rotate(300deg) saturate(1.1)";
      else if (this.settings.palette === 3) ctx.filter = "hue-rotate(145deg)";
      if (this.settings.glow > 0) {
        ctx.shadowColor = "rgba(105, 95, 190, 0.45)";
        ctx.shadowBlur = this.settings.glow * 24;
      }
      ctx.drawImage(this.compositeCanvas, -size / 2, -size / 2, size, size);
      ctx.restore();
    }

    snapshot() {
      return new Promise((resolve, reject) => {
        if (!this.ready) { reject(new Error("The reference is still loading.")); return; }
        try {
          this.activeCanvas.toBlob((blob) => {
            if (blob) resolve(blob); else reject(new Error("The frame could not be captured."));
          }, "image/png");
        } catch (error) { reject(error); }
      });
    }
  }

  window.ChromaRenderer = ChromaRenderer;
})();
