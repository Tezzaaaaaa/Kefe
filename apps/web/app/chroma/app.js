/* CHROMA — SPECTRUM BLOOM bridge.
   The React studio (beui-src/spectrum-bloom-studio.js) owns the interface;
   this classic script owns audio, the reference plate, rendering and the
   small imperative API the studio calls. */
(function () {
  "use strict";

  const CORE = window.SpectrumBloomCore;
  /* The studio (React) owns the stage markup, so the canvas does not exist at
     first paint. The renderer attaches as soon as it appears. */
  let canvas = null;
  let stage = null;
  const audio = new window.ChromaAudio(document.getElementById("audioElement"));
  const settings = {
    reactivity: 1, bloom: 1, detail: 0.4, glow: 0.18, palette: 0, autoRotate: true,
    scene: CORE ? CORE.DEFAULT_SCENE : "bloom",
  };
  let renderer = null;
  let fileInput = null;
  let input = { bass: 0, mid: 0, high: 0, level: 0, active: false };
  let spectrum = new Float32Array(32);
  let lastFrame = performance.now();
  let lastUI = 0;
  let dragDepth = 0;
  let previousVolume = 0.72;
  const listeners = { audio: [], volume: [], display: [], spectrum: [], toast: [], help: [], scene: [] };

  const emit = (channel, ...args) => listeners[channel].forEach((listener) => listener(...args));
  const on = (channel, listener) => {
    listeners[channel].push(listener);
    return () => { listeners[channel] = listeners[channel].filter((item) => item !== listener); };
  };

  function showToast(message, error) {
    emit("toast", message, !!error);
  }

  function persistVolume(value) {
    if (value > 0) previousVolume = value;
  }

  function apply(next) {
    if (!next || typeof next !== "object") return;
    if (Number.isFinite(next.reactivity)) settings.reactivity = Math.min(2, Math.max(0, next.reactivity));
    if (Number.isFinite(next.bloom)) settings.bloom = Math.min(2, Math.max(0, next.bloom));
    if (Number.isFinite(next.detail)) settings.detail = Math.min(1, Math.max(0, next.detail));
    if (Number.isFinite(next.glow)) settings.glow = Math.min(1, Math.max(0, next.glow));
    if (Number.isInteger(next.palette)) settings.palette = next.palette;
    if (typeof next.autoRotate === "boolean") settings.autoRotate = next.autoRotate;
    if (typeof next.scene === "string" && CORE.SCENE_IDS.includes(next.scene)) {
      settings.scene = next.scene;
      setScene(next.scene);
    }
    /* The reference renderer reads `distortion`; detail is the studio's name. */
    settings.distortion = settings.detail;
  }

  /* Scene switching keeps one canvas: the renderer swaps its reference GIF. */
  function setScene(id, options = {}) {
    if (!CORE.SCENE_IDS.includes(id)) return Promise.resolve(false);
    settings.scene = id;
    const scene = CORE.scene(id);
    emit("scene", { id: scene.id, title: scene.title, width: scene.width, height: scene.height });
    /* Before the canvas exists the setting is enough: attach() will construct
       the renderer for this scene. Announcements are skipped until the user
       can see the stage, so a reload does not toast on arrival. */
    if (!renderer) return Promise.resolve(settings.scene === id);
    const quiet = !!options.quiet;
    return Promise.resolve(renderer.switchScene(id)).then((ok) => {
      if (ok && !quiet) showToast(`${scene.title} loaded.`);
      return ok;
    });
  }

  function setVolume(value, fromAudio) {
    const next = Math.min(1, Math.max(0, Number(value)));
    audio.setVolume(next);
    input.volume = next;
    persistVolume(next);
    if (!fromAudio) emit("volume", next);
  }

  function toggleMicrophone() {
    return audio.startMicrophone().then(() => {
      sync();
      return { ok: true };
    }).catch((error) => {
      throw error;
    });
  }

  function openFilePicker() {
    if (!fileInput) {
      fileInput = document.createElement("input");
      fileInput.type = "file";
      fileInput.accept = "audio/*,.mp3,.wav,.m4a,.aac,.flac,.ogg,.opus,.aiff,.aif,.caf,.webm";
      fileInput.hidden = true;
      fileInput.id = "audioFile";
      document.body.appendChild(fileInput);
      fileInput.addEventListener("change", () => {
        chooseFile(fileInput.files && fileInput.files[0]);
        fileInput.value = "";
      });
    }
    fileInput.click();
    return true;
  }

  function chooseFile(file) {
    if (!file) return;
    const extensionOK = /\.(mp3|wav|wave|m4a|aac|flac|ogg|oga|opus|aiff?|caf|webm)$/i.test(file.name);
    if (file.type && !file.type.startsWith("audio/") && !extensionOK) {
      showToast("That doesn’t look like an audio file. Try MP3, WAV, M4A, FLAC or OGG.", true);
      return;
    }
    audio.loadFile(file)
      .then(() => { showToast(`Now playing “${audio.title}”`); sync(); })
      .catch((error) => { showToast(error.message, true); sync(); });
  }

  function setFocus(force) {
    const enabled = typeof force === "boolean" ? force : !document.body.classList.contains("focus-mode");
    document.body.classList.toggle("focus-mode", enabled);
    window.dispatchEvent(new CustomEvent("chroma-focus", { detail: enabled }));
    if (enabled) showToast("Focus mode · press Esc or H to bring back the controls");
  }

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
      else setFocus(true);
    } catch (_) {
      setFocus(true);
      showToast("Fullscreen was unavailable, so focus mode is on.");
    }
  }

  function sync() {
    emit("audio", audio.getState());
  }

  function frame(now) {
    const dt = Math.min(0.1, Math.max(0.001, (now - lastFrame) / 1000));
    lastFrame = now;
    const sample = audio.sample(dt, now);
    input = sample;
    spectrum = sample.spectrum;
    if (renderer) renderer.render(now, { ...sample, bass: sample.bass * settings.bloom, mid: sample.mid, high: sample.high, level: sample.level });
    if (now - lastUI > 200) {
      emit("spectrum", sample.spectrum);
      if (renderer) {
        emit("display", {
          fps: renderer.fps,
          mode: renderer.mode,
          ready: renderer.ready,
          frames: renderer.frames.length,
          loop: renderer.loopPhase(renderer.time),
          loopSeconds: renderer.loopSeconds,
          scene: settings.scene,
        });
      }
      sync();
      lastUI = now;
    }
    requestAnimationFrame(frame);
  }

  audio.onState = sync;

  function hasFiles(event) {
    return Array.from(event.dataTransfer ? event.dataTransfer.types : []).includes("Files");
  }

  function handleDrop(event) {
    if (!hasFiles(event)) return false;
    event.preventDefault();
    return true;
  }

  window.addEventListener("dragenter", (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    dragDepth += 1;
    document.body.classList.add("is-dropping");
  });
  window.addEventListener("dragover", (event) => {
    if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
    handleDrop(event);
  });
  window.addEventListener("dragleave", (event) => {
    if (!handleDrop(event)) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (!dragDepth) document.body.classList.remove("is-dropping");
  });
  window.addEventListener("drop", (event) => {
    if (!handleDrop(event)) return;
    dragDepth = 0;
    document.body.classList.remove("is-dropping");
    const files = Array.from(event.dataTransfer.files || []);
    chooseFile(files.find((file) => file.type.startsWith("audio/") || /\.(mp3|wav|m4a|aac|flac|ogg|opus|aiff?)$/i.test(file.name)) || files[0]);
  });

  window.addEventListener("chroma-renderer-message", (event) => {
    /* Scene switches announce themselves as objects; real failures are strings. */
    if (event.detail && typeof event.detail === "object") return;
    showToast(event.detail, true);
  });
  window.addEventListener("chroma-renderer-ready", () => {
    emit("display", {
      fps: renderer ? renderer.fps : 0,
      mode: renderer ? renderer.mode : "loading",
      ready: true,
      frames: renderer ? renderer.frames.length : 0,
      loop: 0,
      loopSeconds: renderer ? renderer.loopSeconds : 0,
      scene: settings.scene,
    });
    sync();
  });
  window.addEventListener("pagehide", () => {
    if (audio.microphoneStream) audio.stopMicrophone();
  });
  function attach() {
    if (renderer || !CORE) return false;
    canvas = document.getElementById("chromaCanvas");
    stage = document.getElementById("visualStage");
    if (!canvas || !stage) return false;
    try {
      /* Construct on the scene the user last chose (restored from storage). */
      renderer = new window.ChromaRenderer(canvas, settings, { scene: settings.scene });
      if (renderer.activeCanvas !== canvas) {
        renderer.activeCanvas.id = "chromaFallbackCanvas";
        renderer.activeCanvas.setAttribute("aria-label", "Audio-reactive spectrum bloom compatibility output");
        Object.assign(renderer.activeCanvas.style, { width: "100%", height: "100%", display: "block", borderRadius: "0" });
      }
      return true;
    } catch (error) {
      console.error("[CHROMA]", error);
      showToast(error.message || "The visualiser could not start.", true);
      return false;
    }
  }

  if (!CORE) {
    console.error("[CHROMA] The SPECTRUM BLOOM core is missing.");
  } else {
    attach();
    if (!renderer) {
      const observer = new MutationObserver(() => {
        if (attach()) observer.disconnect();
      });
      observer.observe(document.body, { childList: true, subtree: true });
      window.addEventListener("spectrum-bloom-mounted", () => { if (attach()) observer.disconnect(); }, { once: true });
    }
  }

  /* A small imperative surface for the React studio. Volume, transport and
     microphone calls are idempotent so hydration can re-apply them safely. */
  window.spectrumBloom = {
    apply,
    audio,
    renderer: () => renderer,
    settings,
    reducedMotion: !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches),
    onAudio: (listener) => on("audio", listener),
    onVolume: (listener) => on("volume", listener),
    onDisplay: (listener) => on("display", listener),
    onSpectrum: (listener) => on("spectrum", listener),
    onToast: (listener) => on("toast", listener),
    onHelp: (listener) => on("help", listener),
    onScene: (listener) => on("scene", listener),
    setScene,
    getScene: () => CORE.scene(settings.scene),
    scenes: CORE ? CORE.SCENES : [],
    getState: () => audio.getState(),
    isPlaying: () => audio.playing,
    subscribe(host, listener) { void host; void listener; return () => {}; },
    toggle: () => audio.toggle(),
    seek: (fraction) => audio.seek(fraction),
    setVolume,
    openFilePicker,
    toggleMicrophone,
    setFocus,
    toggleFocus: () => setFocus(),
    toggleFullscreen,
    resetView: () => { if (renderer) renderer.resetView(); },
    get previousVolume() { return previousVolume; },
  };

  sync();
  requestAnimationFrame(frame);
})();
