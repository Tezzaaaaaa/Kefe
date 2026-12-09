/* CHROMA — SPECTRUM BLOOM renderer.
   The supplied 800 × 600 GIF is decoded locally; its own 88 frames are the
   bloom. WebGL (or, if unavailable, a Canvas 2D compatibility path) samples
   those frames through the shader core in core.js so audio drives the arch. */
(function () {
  "use strict";

  const CORE = window.SpectrumBloomCore;
  if (!CORE) throw new Error("The SPECTRUM BLOOM core did not load.");

  const FRAME_SECONDS = CORE.FRAME_DELAY;
  const { clamp, fract, smoothstep, fbm2D } = CORE;

  class ChromaRenderer {
    constructor(canvas, settings, options = {}) {
      this.canvas = canvas;
      this.stage = canvas.parentElement;
      this.settings = settings;
      this.options = options;
      this.scene = CORE.scene(options.scene);
      this.resizeSource(this.scene);
      this.gl = null;
      this.program = null;
      this.uniforms = {};
      this.activeCanvas = canvas;
      this.fallbackContext = null;
      this.frames = [];
      this.frameIndex = -1;
      this.uploadedIndex = -1;
      this.duration = 0;
      this.loopSeconds = CORE.LOOP_SECONDS;
      this.ready = false;
      this.time = 0;
      this.lastTime = 0;
      this.drag = { x: 0, y: 0, targetX: 0, targetY: 0 };
      this.zoom = 1;
      this.zoomTarget = 1;
      this.fps = 60;
      this.frameCount = 0;
      this.fpsStarted = performance.now();
      this.reducedMotion = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
      this.mode = "webgl";
      this.patchCanvas = document.createElement("canvas");
      this.patchContext = this.patchCanvas.getContext("2d");
      this.compositeCanvas = document.createElement("canvas");
      this.compositeContext = this.compositeCanvas.getContext("2d", { willReadFrequently: true });
      this.compositeIndex = -1;
      this.restoreFrame = null;
      this.preview = null;
      this.initGL();
      if (options.interactions !== false) this.bindInteraction();
      this.load();
    }

    /* The scene owns the source size, its plate and its ground colour. */
    resizeSource(scene) {
      this.scene = scene;
      this.plate = scene.plate;
      this.plateOrigin = [scene.centre[0] - scene.plate / 2, scene.centre[1] - scene.plate / 2];
      this.ground = scene.ground;
      this.edgeFade = scene.edgeFade;
      this.source = { width: scene.width, height: scene.height, data: null };
      if (this.compositeCanvas) {
        this.compositeCanvas.width = scene.width;
        this.compositeCanvas.height = scene.height;
        this.compositeIndex = -1;
        this.preview = null;
        this.previewData = null;
        this.restoreFrame = null;
      }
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

    uniformNames() {
      return [
        "uResolution", "uSource", "uSourceSize", "uPlateOrigin", "uPlateSize", "uRotation",
        "uZoom", "uTime", "uPulse", "uTwist", "uWarp", "uRim", "uEnergy", "uGlow", "uPalette",
        "uReactivity", "uBass", "uMid", "uHigh", "uLevel", "uGround", "uGain", "uEdgeFade",
      ];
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
        const vertex = this.compile(gl.VERTEX_SHADER, CORE.VERTEX_SHADER);
        const fragment = this.compile(gl.FRAGMENT_SHADER, CORE.FRAGMENT_SHADER);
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
        this.uniformNames().forEach((name) => { this.uniforms[name] = gl.getUniformLocation(program, name); });
        this.texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, this.texture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.uniform1i(this.uniforms.uSource, 0);
        gl.uniform2f(this.uniforms.uSourceSize, this.source.width, this.source.height);
        gl.uniform2f(this.uniforms.uPlateOrigin, this.plateOrigin[0], this.plateOrigin[1]);
        gl.uniform1f(this.uniforms.uPlateSize, this.plate);
        gl.uniform3f(this.uniforms.uGround, this.ground, this.ground, this.ground);
        gl.uniform1f(this.uniforms.uGain, this.scene.gain);
        gl.uniform1f(this.uniforms.uEdgeFade, this.scene.edgeFade);
        gl.clearColor(0.086, 0.086, 0.086, 1);
        this.canvas.addEventListener("webglcontextlost", (event) => {
          event.preventDefault();
          window.dispatchEvent(new CustomEvent("chroma-renderer-message", { detail: "Graphics paused. Reload to restore the renderer." }));
        });
      } catch (error) {
        console.warn("[CHROMA] Using the 2D compatibility renderer:", error.message);
        this.initFallback();
      }
    }

    initFallback() {
      this.mode = "2d";
      this.canvas.style.display = "none";
      const fallback = document.createElement("canvas");
      fallback.className = "chroma-fallback";
      fallback.setAttribute("aria-label", "Audio-reactive spectrum bloom, compatibility renderer");
      this.canvas.parentElement.insertBefore(fallback, this.canvas.nextSibling);
      this.activeCanvas = fallback;
      this.fallbackContext = fallback.getContext("2d");
      window.dispatchEvent(new CustomEvent("chroma-renderer-fallback"));
    }

    async load() {
      return this.loadScene(this.scene, { announce: true });
    }

    /* Loads one scene's GIF into the plate. `announce` is false for live scene
       switches so the studio keeps its single mount and only the stage changes. */
    async loadScene(scene, options = {}) {
      this.ready = false;
      this.frames = [];
      this.frameIndex = -1;
      this.uploadedIndex = -1;
      this.resizeSource(scene);
      try {
        /* Keep embedded/offline loading asynchronous so lifecycle listeners are
           registered before the ready event, just as they are with fetch(). */
        await Promise.resolve();
        if (!window.gifuct) throw new Error("The GIF sequencer did not load.");
        let buffer;
        /* Offline builds embed each scene as base64. The default scene keeps the
           historical #chromaReferenceData id; other scenes use chromaSceneData-<id>. */
        const embedded = document.getElementById(`chromaSceneData-${scene.id}`)
          || (scene.id === CORE.DEFAULT_SCENE ? document.getElementById("chromaReferenceData") : null);
        if (embedded && embedded.textContent.trim()) {
          const binary = window.atob(embedded.textContent.trim());
          const bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
          buffer = bytes.buffer;
        } else {
          const response = await fetch(scene.source);
          if (!response.ok) throw new Error("The reference animation could not be loaded.");
          buffer = await response.arrayBuffer();
        }
        const gif = window.gifuct.parseGIF(buffer);
        this.frames = window.gifuct.decompressFrames(gif, true);
        if (!this.frames.length) throw new Error("The reference animation has no frames.");
        /* Frame starts and duration are milliseconds (sequenceFrame() works in
           ms); the loop length is published in seconds for the readouts. */
        let elapsed = 0;
        this.frames.forEach((frame) => {
          frame.start = elapsed;
          elapsed += this.frameSeconds(frame) * 1000;
        });
        this.duration = elapsed;
        this.loopSeconds = elapsed / 1000;
        this.time = 0;
        this.resetComposite();
        this.drawFrame(0);
        this.uploadFrame();
        this.ready = true;
        window.dispatchEvent(new CustomEvent("chroma-renderer-ready", { detail: { scene: scene.id } }));
        if (options.announce !== false) {
          window.dispatchEvent(new CustomEvent("chroma-renderer-message", { detail: { scene: scene.id } }));
        }
        return true;
      } catch (error) {
        console.error("[CHROMA]", error);
        window.dispatchEvent(new CustomEvent("chroma-renderer-message", { detail: error.message }));
        return false;
      }
    }

    /* Live scene switch: the same canvas, a different reference. */
    async switchScene(id) {
      const next = CORE.scene(id);
      if (next.id === this.scene.id && this.ready) return true;
      this.resizeSource(next);
      return this.loadScene(next);
    }

    /* Both references are authored at 3–4 cs per frame. A decoded delay of 0 or
       undefined means "not authored" (the bloom's first frame), not "instant":
       fall back to the 30 ms cadence and keep the browser's 20 ms floor. */
    frameSeconds(frame) {
      const delay = Number.isFinite(frame.delay) && frame.delay > 0 ? frame.delay : FRAME_SECONDS * 1000;
      return Math.max(20, delay) / 1000;
    }

    resetComposite() {
      this.compositeContext.globalCompositeOperation = "source-over";
      this.compositeContext.fillStyle = this.ground > 0.05 ? "#222222" : "#000000";
      this.compositeContext.fillRect(0, 0, this.compositeCanvas.width, this.compositeCanvas.height);
      this.compositeIndex = -1;
      this.restoreFrame = null;
    }

    applyFrame(index) {
      const context = this.compositeContext;
      const width = this.compositeCanvas.width;
      const height = this.compositeCanvas.height;
      const previous = this.frames[this.compositeIndex];
      if (previous) {
        if (previous.disposalType === 2) {
          const dims = previous.dims;
          context.fillStyle = "#222222";
          context.fillRect(dims.left, dims.top, dims.width, dims.height);
        } else if (previous.disposalType === 3 && this.restoreFrame) {
          context.putImageData(this.restoreFrame, 0, 0);
          this.restoreFrame = null;
        }
      }
      const frame = this.frames[index];
      const dims = frame.dims;
      if (frame.disposalType === 3) this.restoreFrame = context.getImageData(0, 0, width, height);
      if (this.patchCanvas.width !== dims.width || this.patchCanvas.height !== dims.height) {
        this.patchCanvas.width = dims.width;
        this.patchCanvas.height = dims.height;
      }
      const image = this.patchContext.createImageData(dims.width, dims.height);
      image.data.set(frame.patch);
      this.patchContext.putImageData(image, 0, 0);
      context.drawImage(this.patchCanvas, dims.left, dims.top);
      this.compositeIndex = index;
    }

    drawFrame(index) {
      if (index === this.compositeIndex) return false;
      if (index < this.compositeIndex || index > this.compositeIndex + 1) this.resetComposite();
      while (this.compositeIndex < index) this.applyFrame(this.compositeIndex + 1);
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
        if (event.target.closest("button, input, a, [role=slider], [role=switch], [role=tab]")) return;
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

    resetView() {
      this.drag.targetX = 0;
      this.drag.targetY = 0;
      this.zoomTarget = 1;
    }

    resize() {
      const ex = window.kefeExportSize;
      const rect = ex ? { width: ex.w, height: ex.h } : this.stage.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) return false;
      const dpr = ex ? 1 : Math.min(window.devicePixelRatio || 1, 1.6);
      let width = Math.round(rect.width * dpr);
      let height = Math.round(rect.height * dpr);
      const maxSide = ex ? 3840 : 1600;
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
      if (this.gl && !this.gl.isContextLost()) this.gl.viewport(0, 0, width, height);
      if (this.fallbackContext) this.fallbackContext.imageSmoothingEnabled = true;
      return true;
    }

    uniform1f(name, value) {
      const location = this.uniforms[name];
      if (location) this.gl.uniform1f(location, value);
    }

    /* Reference frame for the current clock, in frames. */
    sequenceFrame(time) {
      if (!this.frames.length) return 0;
      const position = ((time * 1000) % this.duration + this.duration) % this.duration;
      for (let i = 0; i < this.frames.length; i += 1) {
        const frame = this.frames[i];
        const span = this.frameSeconds(frame) * 1000;
        if (position >= frame.start && position < frame.start + span) return i;
      }
      return this.frames.length - 1;
    }

    loopPhase(time) {
      if (!this.loopSeconds) return 0;
      return fract(time / this.loopSeconds);
    }

    updateSequence(uniforms, audio) {
      if (!this.ready || !this.frames.length) return;
      const sourceTime = CORE.referenceTime(this.time, uniforms);
      const index = this.sequenceFrame(sourceTime);
      if (this.drawFrame(index)) {
        this.uploadFrame();
        if (this.fallbackContext) this.preview = null;
      }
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
        active: !!audio.active,
      };
      const uniforms = CORE.audioUniforms(settings, input);
      /* One clock drives both the plate rotation and the reference frames, so
         the artwork keeps moving before audio starts. Bass accelerates it. */
      this.clock = CORE.advance(this.clock === undefined ? 0 : this.clock, dt, settings, input);
      this.time = this.clock;
      this.rotation = 0;
      if (this.ready && settings.autoRotate && !this.reducedMotion) {
        this.rotation = this.time * 0.05;
      }
      const ease = 1 - Math.exp(-dt * 8);
      this.drag.x += (this.drag.targetX - this.drag.x) * ease;
      this.drag.y += (this.drag.targetY - this.drag.y) * ease;
      this.zoom += (this.zoomTarget - this.zoom) * ease;
      this.updateSequence(uniforms, input);

      const glow = (settings.glow === undefined ? 0.18 : settings.glow);
      const palette = this.resolvePalette(settings);

      if (this.mode === "webgl" && this.gl && !this.gl.isContextLost()) {
        const gl = this.gl;
        gl.clear(gl.COLOR_BUFFER_BIT);
        if (this.ready) {
          gl.useProgram(this.program);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, this.texture);
          gl.uniform2f(this.uniforms.uResolution, this.activeCanvas.width, this.activeCanvas.height);
          this.uniform1f("uTime", this.time);
          this.uniform1f("uPulse", uniforms.pulse);
          this.uniform1f("uTwist", uniforms.twist);
          this.uniform1f("uWarp", uniforms.warp);
          this.uniform1f("uRim", uniforms.rim);
          this.uniform1f("uEnergy", uniforms.energy);
          this.uniform1f("uGlow", glow);
          this.uniform1f("uPalette", palette);
          this.uniform1f("uReactivity", settings.reactivity);
          this.uniform1f("uBass", uniforms.bass);
          this.uniform1f("uMid", uniforms.mid);
          this.uniform1f("uHigh", uniforms.high);
          this.uniform1f("uLevel", uniforms.level);
          this.uniform1f("uZoom", this.zoom);
          gl.uniform2f(this.uniforms.uRotation, this.drag.x + (this.rotation || 0), this.drag.y);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
        }
      } else if (this.fallbackContext) {
        this.drawFallback(uniforms, palette, glow);
      }

      this.frameCount += 1;
      if (now - this.fpsStarted > 1000) {
        this.fps = Math.round(this.frameCount * 1000 / (now - this.fpsStarted));
        this.frameCount = 0;
        this.fpsStarted = now;
      }
    }

    resolvePalette(settings) {
      return settings.palette ? settings.palette : 0;
    }

    buildPreview() {
      /* Cache a small premultiplied copy of the current frame for the 2D path. */
      const source = this.compositeCanvas;
      const width = 400;
      const height = 300;
      if (!this.preview) {
        this.preview = document.createElement("canvas");
        this.preview.width = width;
        this.preview.height = height;
        this.previewContext = this.preview.getContext("2d");
        this.previewContext.imageSmoothingEnabled = true;
      }
      this.previewContext.drawImage(source, 0, 0, width, height);
      this.previewData = this.previewContext.getImageData(0, 0, width, height).data;
    }

    drawFallback(uniforms, palette, glow) {
      const ctx = this.fallbackContext;
      const width = this.activeCanvas.width;
      const height = this.activeCanvas.height;
      if (!this.ready) {
        ctx.fillStyle = "#161616";
        ctx.fillRect(0, 0, width, height);
        return;
      }
      if (!this.previewData || !this.previewFrame || this.previewFrame !== this.frameIndex) {
        this.buildPreview();
        this.previewFrame = this.frameIndex;
      }
      const unit = Math.min(width, height);
      const scale = unit / 2 / this.plate;
      const image = ctx.createImageData(width, height);
      const data = image.data;
      const preview = this.previewData;
      const previewWidth = 400;
      const previewHeight = 300;
      const origin = this.plateOrigin;
      const warp = uniforms.warp;
      const yaw = this.drag.x * 0.22 + (this.rotation || 0) * 0.22;
      const pitch = this.drag.y;
      const zoom = this.zoom * uniforms.pulse;
      const cosYaw = Math.cos(yaw);
      const sinYaw = Math.sin(yaw);
      const twist = uniforms.twist * 0.6;
      const cosTwist = Math.cos(twist);
      const sinTwist = Math.sin(twist);
      const time = this.time;
      for (let y = 0; y < height; y += 1) {
        const rowBase = y * width;
        for (let x = 0; x < width; x += 1) {
          let px = (x + 0.5 - 0.5 * width) / unit;
          let py = (y + 0.5 - 0.5 * height) / unit;
          px /= zoom;
          py /= zoom;
          let rx = px * cosYaw - py * sinYaw;
          let ry = px * sinYaw + py * cosYaw;
          px = rx; py = ry;
          px += py * pitch * 0.12;
          rx = px * cosTwist - py * sinTwist;
          ry = px * sinTwist + py * cosTwist;
          px = rx; py = ry;
          const n1 = fbm2D(px * 3.1, py * 3.1 + time * 0.10, 3);
          const n2 = fbm2D(px * 3.1 + 4.2, py * 3.1 + 1.7 - time * 0.08, 3);
          px += (n1 - 0.5) * warp;
          py += (n2 - 0.5) * warp;
          const plateX = 0.5 + px;
          const plateY = 0.5 - py;
          const su = (origin[0] + plateX * this.plate) / this.source.width;
          const sv = (origin[1] + plateY * this.plate) / this.source.height;
          const index = (rowBase + x) * 4;
          const groundLevel = Math.round(this.ground * 255);
          if (su < 0 || su > 1 || sv < 0 || sv > 1) {
            data[index] = groundLevel; data[index + 1] = groundLevel; data[index + 2] = groundLevel; data[index + 3] = 255;
            continue;
          }
          const sx = Math.min(previewWidth - 1, Math.max(0, Math.round(su * (previewWidth - 1))));
          const sy = Math.min(previewHeight - 1, Math.max(0, Math.round(sv * (previewHeight - 1))));
          const si = (sy * previewWidth + sx) * 4;
          let r = preview[si];
          let g = preview[si + 1];
          let b = preview[si + 2];
          if (palette) {
            const remapped = this.remap(r, g, b, palette);
            r = remapped[0]; g = remapped[1]; b = remapped[2];
          }
          const rad = Math.sqrt((plateX - 0.5) * (plateX - 0.5) + (plateY - 0.5) * (plateY - 0.5)) * 2;
          const rim = smoothstep(0, 0.16, rad) * (1 - smoothstep(0.74, 0.98, rad));
          const lift = 1 + uniforms.energy + rim * uniforms.rim * 0.3 + glow * 0.06;
          data[index] = clamp(Math.round(r * lift), 0, 255);
          data[index + 1] = clamp(Math.round(g * lift + rim * uniforms.rim * 12), 0, 255);
          data[index + 2] = clamp(Math.round(b * lift + rim * uniforms.rim * 20), 0, 255);
          data[index + 3] = 255;
        }
      }
      ctx.putImageData(image, 0, 0);
    }

    remap(r, g, b, palette) {
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const delta = max - min;
      if (max < 6 || delta < 6) return [r, g, b];
      let hue;
      if (max === r) hue = ((g - b) / delta) % 6;
      else if (max === g) hue = (b - r) / delta + 2;
      else hue = (r - g) / delta + 4;
      hue /= 6;
      if (hue < 0) hue += 1;
      const saturation = delta / max;
      const value = max / 255;
      let next = hue;
      if (palette === 1) next = 0.14 + (0.47 - 0.14) * hue;
      else if (palette === 2) next = fract(0.94 + hue * 0.22);
      else if (palette === 3) next = 0.48 + (0.78 - 0.48) * hue;
      const k = (n) => (n + next * 6) % 6;
      const f = (n) => value - value * Math.min(1, saturation * 1.04) * Math.max(0, Math.min(k(n), 4 - k(n), 1));
      return [Math.round(f(5) * 255), Math.round(f(3) * 255), Math.round(f(1) * 255)];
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
