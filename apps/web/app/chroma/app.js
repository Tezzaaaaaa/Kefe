/* CHROMA — interface and render lifecycle. */
(function () {
  "use strict";

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const defaults = { reactivity: 1, flow: 1, distortion: 0.42, glow: 0, palette: 0, autoRotate: true };
  const paletteNames = ["Spectrum", "Acid", "Heat", "Glacier"];
  const storageKey = "chroma.visual.settings.v2";
  let settings = { ...defaults };
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "null");
    if (saved && typeof saved === "object") {
      ["reactivity", "flow", "distortion", "glow"].forEach((key) => {
        if (Number.isFinite(saved[key])) settings[key] = saved[key];
      });
      if (Number.isInteger(saved.palette) && saved.palette >= 0 && saved.palette <= 3) settings.palette = saved.palette;
      if (typeof saved.autoRotate === "boolean") settings.autoRotate = saved.autoRotate;
    }
  } catch (_) { /* Storage can be disabled without affecting the experience. */ }

  settings.reactivity = Math.max(0, Math.min(2, settings.reactivity));
  settings.flow = Math.max(0, Math.min(2, settings.flow));
  settings.distortion = Math.max(0, Math.min(1, settings.distortion));
  settings.glow = Math.max(0, Math.min(1, settings.glow));

  const canvas = $("#chromaCanvas");
  const stage = $("#visualStage");
  const audio = new ChromaAudio($("#audioElement"));
  const renderer = new ChromaRenderer(canvas, settings);
  const playButton = $("#playButton");
  const fileInput = $("#audioFile");
  const timeline = $("#timeline");
  const volume = $("#volume");
  const helpDialog = $("#helpDialog");
  const toast = $("#toast");
  const toastMessage = $("#toastMessage");
  const graph = $("#frequencyGraph");
  let toastTimer = null;
  let currentState = audio.getState();
  let mediaRecorder = null;
  let recordingStream = null;
  let recordingChunks = [];
  let recordingTimer = null;
  let recordingStartedAt = 0;
  let isRecording = false;
  let seeking = false;
  let lastFrame = performance.now();
  let lastUIUpdate = 0;
  let dragDepth = 0;
  let previousVolume = audio.volume || 0.72;

  for (let i = 0; i < 32; i += 1) graph.appendChild(document.createElement("i"));
  const graphBars = $$("i", graph);

  function persist() {
    try { localStorage.setItem(storageKey, JSON.stringify(settings)); } catch (_) { /* private mode */ }
  }

  function rangeProgress(input) {
    const min = Number(input.min || 0);
    const max = Number(input.max || 100);
    const value = Number(input.value || 0);
    const progress = max > min ? (value - min) / (max - min) * 100 : 0;
    input.style.setProperty("--range-progress", `${Math.max(0, Math.min(100, progress))}%`);
  }

  function formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
    const rounded = Math.floor(seconds);
    const minutes = Math.floor(rounded / 60);
    return `${minutes}:${String(rounded % 60).padStart(2, "0")}`;
  }

  function showToast(message, error = false) {
    window.clearTimeout(toastTimer);
    toastMessage.textContent = message;
    toast.classList.toggle("is-error", error);
    toast.classList.add("is-visible");
    toastTimer = window.setTimeout(() => toast.classList.remove("is-visible"), error ? 4600 : 2800);
  }

  function setIcon(button, icon) {
    const use = $("use", button);
    if (use) use.setAttribute("href", `#i-${icon}`);
  }

  function syncSettingsUI() {
    $$('[data-setting]').forEach((input) => {
      const key = input.dataset.setting;
      input.value = settings[key];
      rangeProgress(input);
      const output = $(`#${key}Value`);
      if (output) {
        if (key === "reactivity" || key === "flow") output.textContent = `${Number(settings[key]).toFixed(2)}×`;
        else output.textContent = `${Math.round(settings[key] * 100)}%`;
      }
    });
    $$(".palette-button").forEach((button) => {
      const active = Number(button.dataset.palette) === settings.palette;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    $("#paletteName").textContent = paletteNames[settings.palette];
    $("#autoRotate").setAttribute("aria-checked", String(settings.autoRotate));
  }

  function syncAudioUI(state) {
    currentState = state;
    $("#trackTitle").textContent = state.title;
    $("#trackSubtitle").textContent = state.subtitle;
    setIcon(playButton, state.playing ? "pause" : "play");
    playButton.setAttribute("aria-label", state.pending ? "Loading audio" : state.playing ? "Pause audio" : state.source === "file" ? "Play track" : "Play built-in demo");
    playButton.classList.toggle("is-playing", state.playing);
    playButton.disabled = state.pending;
    timeline.disabled = !state.seekable;
    timeline.setAttribute("aria-label", state.seekable ? "Seek through track" : "Timeline available for uploaded audio");
    $("#duration").textContent = state.source === "file" ? formatTime(state.duration) : state.source === "microphone" ? "MIC" : "LIVE";
    $$(".mic-trigger").forEach((button) => {
      const live = state.source === "microphone";
      button.classList.toggle("is-live", live);
      button.setAttribute("aria-pressed", String(live));
      button.disabled = state.pending;
      button.title = live ? "Stop microphone" : "Use live microphone input";
    });
    const status = $("#sourceStatus");
    const inputLabel = $("#inputLabel");
    if (isRecording) {
      status.textContent = "RECORDING";
      inputLabel.textContent = "CAPTURING";
    } else if (state.pending) {
      status.textContent = "CONNECTING";
      inputLabel.textContent = "WAITING";
    } else if (state.source === "microphone") {
      status.textContent = "MIC LIVE";
      inputLabel.textContent = "LIVE INPUT";
    } else if (state.source === "file") {
      status.textContent = state.playing ? "AUDIO PLAYING" : "AUDIO PAUSED";
      inputLabel.textContent = state.playing ? "FILE INPUT" : "PAUSED";
    } else if (state.source === "demo") {
      status.textContent = state.playing ? "GENERATIVE LIVE" : "DEMO PAUSED";
      inputLabel.textContent = state.playing ? "DEMO INPUT" : "PAUSED";
    } else {
      status.textContent = "DEMO READY";
      inputLabel.textContent = "SIMULATED";
    }
    graph.classList.toggle("is-live", state.playing);
  }

  audio.onState = syncAudioUI;

  async function chooseFile(file) {
    if (!file) return;
    const extensionOK = /\.(mp3|wav|wave|m4a|aac|flac|ogg|oga|opus|aiff?|caf|webm)$/i.test(file.name);
    if (file.type && !file.type.startsWith("audio/") && !extensionOK) {
      showToast("That doesn’t look like an audio file. Try MP3, WAV, M4A, FLAC or OGG.", true);
      return;
    }
    if (!file.type && !extensionOK) {
      showToast("Choose an MP3, WAV, M4A, FLAC or OGG audio file.", true);
      return;
    }
    try {
      await audio.loadFile(file);
      showToast(`Now playing “${audio.title}”`);
    } catch (error) { showToast(error.message, true); }
  }

  async function toggleMicrophone() {
    try {
      await audio.startMicrophone();
      if (audio.source === "microphone") showToast("Microphone live — make some noise.");
      else showToast("Microphone stopped. Press play for the demo.");
    } catch (error) { showToast(error.message, true); }
  }

  async function togglePlayback() {
    try { await audio.toggle(); }
    catch (error) { showToast(error.message || "Audio playback could not be started.", true); }
  }

  function downloadBlob(blob, extension) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `chroma-${new Date().toISOString().replace(/[:.]/g, "-")}.${extension}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function saveFrame() {
    try {
      const blob = await renderer.snapshot();
      downloadBlob(blob, "png");
      showToast("Frame saved as a PNG.");
    } catch (error) { showToast(error.message || "This frame could not be saved.", true); }
  }

  function updateRecordingUI() {
    const button = $("#recordButton");
    button.classList.toggle("is-recording", isRecording);
    button.setAttribute("aria-pressed", String(isRecording));
    button.setAttribute("aria-label", isRecording ? "Stop recording and download video" : "Record and download video");
    button.title = isRecording ? "Stop and download video (D)" : "Record / download video (D)";
    const elapsed = isRecording ? (performance.now() - recordingStartedAt) / 1000 : 0;
    $("#recordLabel").textContent = isRecording ? formatTime(elapsed) : "Record";
  }

  function cleanUpRecording() {
    window.clearInterval(recordingTimer);
    recordingTimer = null;
    if (recordingStream) recordingStream.getVideoTracks().forEach((track) => track.stop());
    recordingStream = null;
    mediaRecorder = null;
    recordingChunks = [];
    isRecording = false;
    updateRecordingUI();
    syncAudioUI(audio.getState());
  }

  function stopRecording() {
    if (mediaRecorder && mediaRecorder.state !== "inactive") mediaRecorder.stop();
    else cleanUpRecording();
  }

  async function toggleRecording() {
    if (isRecording) { stopRecording(); return; }
    if (!renderer.ready) { showToast("Wait for the reference to finish loading.", true); return; }
    if (typeof MediaRecorder !== "function" || !renderer.activeCanvas.captureStream) {
      showToast("Video recording is not supported in this browser. You can still save a PNG frame.", true);
      return;
    }
    const mimeType = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"]
      .find((type) => MediaRecorder.isTypeSupported(type));
    if (!mimeType) { showToast("This browser cannot record WebM video. Try Chrome, Edge or Firefox.", true); return; }
    try {
      if (audio.pending) { showToast("Wait for the audio input to finish connecting.", true); return; }
      if (!audio.getState().playing) await audio.toggle();
      await audio.ensureContext();
      recordingStream = renderer.activeCanvas.captureStream(30);
      audio.recordingTracks().forEach((track) => recordingStream.addTrack(track));
      recordingChunks = [];
      const recorder = new MediaRecorder(recordingStream, { mimeType, videoBitsPerSecond: 8000000 });
      mediaRecorder = recorder;
      recorder.addEventListener("dataavailable", (event) => {
        if (event.data && event.data.size) recordingChunks.push(event.data);
      });
      recorder.addEventListener("error", (event) => {
        showToast(event.error && event.error.message ? event.error.message : "Video recording failed.", true);
        cleanUpRecording();
      });
      recorder.addEventListener("stop", () => {
        const blob = new Blob(recordingChunks, { type: mimeType });
        if (blob.size) {
          downloadBlob(blob, "webm");
          showToast("Video downloaded as WebM.");
        } else {
          showToast("No video was captured. Please try again.", true);
        }
        cleanUpRecording();
      }, { once: true });
      recorder.start(250);
      isRecording = true;
      recordingStartedAt = performance.now();
      updateRecordingUI();
      syncAudioUI(audio.getState());
      recordingTimer = window.setInterval(updateRecordingUI, 250);
      showToast("Recording started. Press Record again to stop and download.");
    } catch (error) {
      cleanUpRecording();
      showToast(error.message || "Video recording could not be started.", true);
    }
  }

  function setFocus(force) {
    const enabled = typeof force === "boolean" ? force : !document.body.classList.contains("focus-mode");
    document.body.classList.toggle("focus-mode", enabled);
    $("#focusButton").setAttribute("aria-label", enabled ? "Exit focus mode" : "Enter focus mode");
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

  function openHelp() {
    if (typeof helpDialog.showModal === "function") helpDialog.showModal();
    else helpDialog.setAttribute("open", "");
  }

  function closeHelp() {
    if (typeof helpDialog.close === "function") helpDialog.close();
    else helpDialog.removeAttribute("open");
  }

  $$('[data-setting]').forEach((input) => {
    input.addEventListener("input", () => {
      const key = input.dataset.setting;
      settings[key] = Number(input.value);
      rangeProgress(input);
      const output = $(`#${key}Value`);
      if (key === "reactivity" || key === "flow") output.textContent = `${settings[key].toFixed(2)}×`;
      else output.textContent = `${Math.round(settings[key] * 100)}%`;
      persist();
    });
  });

  $$(".palette-button").forEach((button) => {
    button.addEventListener("click", () => {
      settings.palette = Number(button.dataset.palette);
      syncSettingsUI();
      persist();
    });
  });

  $("#autoRotate").addEventListener("click", () => {
    settings.autoRotate = !settings.autoRotate;
    $("#autoRotate").setAttribute("aria-checked", String(settings.autoRotate));
    persist();
  });

  $("#resetSettings").addEventListener("click", () => {
    Object.assign(settings, defaults);
    renderer.drag.targetX = 0;
    renderer.drag.targetY = 0;
    renderer.zoomTarget = 1;
    syncSettingsUI();
    persist();
    showToast("Visual settings restored.");
  });

  $$(".upload-trigger").forEach((button) => button.addEventListener("click", () => fileInput.click()));
  fileInput.addEventListener("change", () => {
    chooseFile(fileInput.files && fileInput.files[0]);
    fileInput.value = "";
  });
  $$(".mic-trigger").forEach((button) => button.addEventListener("click", toggleMicrophone));
  playButton.addEventListener("click", togglePlayback);
  $("#recordButton").addEventListener("click", toggleRecording);
  $("#snapshotButton").addEventListener("click", saveFrame);
  $("#focusButton").addEventListener("click", () => setFocus());
  $("#focusExit").addEventListener("click", () => setFocus(false));
  $("#fullscreenButton").addEventListener("click", toggleFullscreen);
  $$(".help-trigger").forEach((button) => button.addEventListener("click", openHelp));
  $("#closeHelp").addEventListener("click", closeHelp);
  $("#startExploring").addEventListener("click", closeHelp);
  helpDialog.addEventListener("click", (event) => {
    if (event.target !== helpDialog) return;
    const rect = helpDialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) closeHelp();
  });

  timeline.addEventListener("pointerdown", () => { seeking = true; });
  window.addEventListener("pointerup", () => { seeking = false; });
  timeline.addEventListener("input", () => {
    rangeProgress(timeline);
    audio.seek(Number(timeline.value) / 1000);
  });
  volume.addEventListener("input", () => {
    const value = Number(volume.value);
    audio.setVolume(value);
    rangeProgress(volume);
    setIcon($("#muteButton"), value === 0 ? "muted" : "volume");
    $("#muteButton").setAttribute("aria-label", value === 0 ? "Unmute audio" : "Mute audio");
    if (value > 0) previousVolume = value;
  });
  $("#muteButton").addEventListener("click", () => {
    const next = audio.volume > 0 ? 0 : previousVolume;
    volume.value = next;
    audio.setVolume(next);
    rangeProgress(volume);
    setIcon($("#muteButton"), next === 0 ? "muted" : "volume");
    $("#muteButton").setAttribute("aria-label", next === 0 ? "Unmute audio" : "Mute audio");
  });

  document.addEventListener("fullscreenchange", () => {
    const full = Boolean(document.fullscreenElement);
    $("#fullscreenButton").setAttribute("aria-label", full ? "Exit fullscreen" : "Enter fullscreen");
  });

  function hasFiles(event) {
    return Array.from(event.dataTransfer ? event.dataTransfer.types : []).includes("Files");
  }
  window.addEventListener("dragenter", (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    dragDepth += 1;
    $("#dropOverlay").classList.add("is-visible");
  });
  window.addEventListener("dragover", (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  });
  window.addEventListener("dragleave", (event) => {
    if (!hasFiles(event)) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (!dragDepth) $("#dropOverlay").classList.remove("is-visible");
  });
  window.addEventListener("drop", (event) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    dragDepth = 0;
    $("#dropOverlay").classList.remove("is-visible");
    const files = Array.from(event.dataTransfer.files || []);
    chooseFile(files.find((file) => file.type.startsWith("audio/") || /\.(mp3|wav|m4a|aac|flac|ogg|opus|aiff?)$/i.test(file.name)) || files[0]);
  });

  document.addEventListener("keydown", (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const tag = event.target && event.target.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (event.target && event.target.isContentEditable)) return;
    if (helpDialog.open && event.key !== "Escape") return;
    if (event.code === "Space" && tag !== "BUTTON" && tag !== "A") {
      event.preventDefault();
      togglePlayback();
    } else if (event.key.toLowerCase() === "h") {
      event.preventDefault();
      setFocus();
    } else if (event.key.toLowerCase() === "f") {
      event.preventDefault();
      toggleFullscreen();
    } else if (event.key.toLowerCase() === "s") {
      event.preventDefault();
      saveFrame();
    } else if (event.key.toLowerCase() === "d") {
      event.preventDefault();
      toggleRecording();
    } else if (event.key === "Escape" && document.body.classList.contains("focus-mode")) {
      setFocus(false);
    }
  });

  window.addEventListener("chroma-renderer-message", (event) => showToast(event.detail, true));
  window.addEventListener("chroma-renderer-ready", () => {
    $("#engineStatus").textContent = renderer.mode === "webgl" ? "Reference online" : "Compatibility renderer";
  });
  window.addEventListener("pagehide", () => {
    if (isRecording) stopRecording();
    if (audio.microphoneStream) audio.stopMicrophone();
  });

  function updateTimeline() {
    const state = audio.getState();
    $("#currentTime").textContent = state.source === "microphone" ? "LIVE" : formatTime(state.currentTime);
    $("#duration").textContent = state.source === "file" ? formatTime(state.duration) : state.source === "microphone" ? "MIC" : "LIVE";
    if (seeking) return;
    let fraction = 0;
    if (state.seekable) fraction = state.currentTime / state.duration;
    else if (state.source === "demo") fraction = (state.currentTime % 8.5714) / 8.5714;
    timeline.value = Math.round(Math.max(0, Math.min(1, fraction || 0)) * 1000);
    rangeProgress(timeline);
  }

  function frame(now) {
    const dt = Math.min(0.1, Math.max(0.001, (now - lastFrame) / 1000));
    lastFrame = now;
    const analysis = audio.sample(dt, now);
    renderer.render(now, analysis);
    for (let i = 0; i < graphBars.length; i += 1) {
      const value = Math.max(0.035, Math.min(1, analysis.spectrum[i]));
      graphBars[i].style.height = `${Math.round(value * 100)}%`;
    }
    if (now - lastUIUpdate > 250) {
      $("#fpsCounter").textContent = renderer.mode === "webgl" ? "LIVE SHADER" : "2D CANVAS";
      updateTimeline();
      lastUIUpdate = now;
    }
    requestAnimationFrame(frame);
  }

  syncSettingsUI();
  syncAudioUI(currentState);
  updateRecordingUI();
  rangeProgress(volume);
  rangeProgress(timeline);
  if (renderer.mode === "2d") {
    $("#engineStatus").textContent = "Compatibility renderer";
    $$(".render-details span")[1].textContent = "CANVAS / 2D";
  }
  requestAnimationFrame(frame);

  /* A small public surface makes renderer/audio integration testable without
     exposing files or microphone data. */
  window.chroma = { audio, renderer, settings, saveFrame, setFocus, toggleRecording, get isRecording() { return isRecording; } };
})();
