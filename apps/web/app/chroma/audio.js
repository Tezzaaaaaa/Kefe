/* CHROMA — local Web Audio playback, generative demo and frequency analysis. */
(function () {
  "use strict";

  /* Filenames are untrusted input. They are rendered as text today, but the
     value is normalised here so no future renderer can reinterpret it as HTML. */
  function labelFromFilename(name) {
    const base = String(name || "")
      .replace(/\.[^.]+$/, "")
      .replace(/[<>&"'`]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    return base.slice(0, 120) || "Untitled track";
  }

  const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));

  class ChromaAudio {
    constructor(element) {
      this.element = element;
      this.context = null;
      this.analyser = null;
      this.master = null;
      this.mediaSource = null;
      this.recordingDestination = null;
      this.microphoneSource = null;
      this.microphoneStream = null;
      this.demoBus = null;
      this.demoTimer = null;
      this.demoPlaying = false;
      this.demoElapsed = 0;
      this.demoStartedAt = 0;
      this.nextNoteTime = 0;
      this.step = 0;
      this.noiseBuffer = null;
      this.source = "idle";
      this.playing = false;
      this.pending = false;
      this.title = "Chromatic study";
      this.subtitle = "Built-in soundscape · 112 BPM";
      this.volume = 0.72;
      this.objectURL = "";
      this.frequencyData = null;
      this.timeData = null;
      this.smooth = { bass: 0.1, mid: 0.08, high: 0.04, level: 0.08 };
      this.spectrum = new Float32Array(32);
      this.onState = null;
      this.element.volume = 1;
      this.bindElement();
    }

    bindElement() {
      this.element.addEventListener("play", () => {
        if (this.source !== "file") return;
        this.playing = true;
        this.emit();
      });
      this.element.addEventListener("pause", () => {
        if (this.source !== "file") return;
        this.playing = false;
        this.emit();
      });
      this.element.addEventListener("ended", () => {
        if (this.source !== "file") return;
        this.playing = false;
        this.emit();
      });
      this.element.addEventListener("loadedmetadata", () => {
        if (this.source === "file") this.emit();
      });
      this.element.addEventListener("error", () => {
        if (this.source !== "file") return;
        this.playing = false;
        this.subtitle = "This audio format could not be played";
        this.emit();
      });
    }

    getState() {
      return {
        source: this.source,
        playing: this.playing,
        pending: this.pending,
        title: this.title,
        subtitle: this.subtitle,
        duration: this.source === "file" && Number.isFinite(this.element.duration) ? this.element.duration : 0,
        currentTime: this.currentTime(),
        seekable: this.source === "file" && Number.isFinite(this.element.duration) && this.element.duration > 0,
      };
    }

    emit() {
      if (typeof this.onState === "function") this.onState(this.getState());
    }

    currentTime() {
      if (this.source === "file") return this.element.currentTime || 0;
      if (this.source === "demo") {
        return this.demoElapsed + (this.demoPlaying && this.context ? Math.max(0, this.context.currentTime - this.demoStartedAt) : 0);
      }
      return 0;
    }

    async ensureContext() {
      if (!this.context) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) throw new Error("Web Audio is not supported in this browser.");
        this.context = new AudioContext();
        this.analyser = this.context.createAnalyser();
        this.analyser.fftSize = 2048;
        this.analyser.smoothingTimeConstant = 0.72;
        this.analyser.minDecibels = -88;
        this.analyser.maxDecibels = -18;
        this.master = this.context.createGain();
        this.master.gain.value = this.volume;
        /* Analysis is a branch, not an inline effect. Microphone input can connect
           to the analyser without being routed to the speakers (no feedback). */
        this.master.connect(this.analyser);
        this.master.connect(this.context.destination);
        this.recordingDestination = this.context.createMediaStreamDestination();
        this.master.connect(this.recordingDestination);
        this.frequencyData = new Uint8Array(this.analyser.frequencyBinCount);
        this.timeData = new Uint8Array(this.analyser.fftSize);
      }
      if (this.context.state === "suspended") await this.context.resume();
      return this.context;
    }

    ensureMediaSource() {
      if (!this.mediaSource) {
        this.mediaSource = this.context.createMediaElementSource(this.element);
        this.mediaSource.connect(this.master);
      }
    }

    setVolume(value) {
      this.volume = clamp(Number(value));
      if (this.master && this.context) {
        this.master.gain.cancelScheduledValues(this.context.currentTime);
        this.master.gain.setTargetAtTime(this.volume, this.context.currentTime, 0.025);
      }
      const output = document.getElementById("volume");
      if (output && Number(output.value) !== Math.round(this.volume * 100)) {
        output.value = Math.round(this.volume * 100);
      }
    }

    async toggle() {
      if (this.pending) return;
      if (this.source === "microphone") {
        this.stopMicrophone();
        this.source = "idle";
        this.playing = false;
        this.title = "Chromatic study";
        this.subtitle = "Built-in soundscape · 112 BPM";
        this.emit();
        return;
      }
      if (this.source === "file") {
        if (this.element.paused) {
          await this.ensureContext();
          if (this.element.ended) this.element.currentTime = 0;
          await this.element.play();
        } else {
          this.element.pause();
        }
        return;
      }
      if (this.source === "demo" && this.demoPlaying) this.pauseDemo();
      else await this.startDemo();
    }

    async loadFile(file) {
      if (!file) return;
      this.pending = true;
      this.emit();
      try {
        await this.ensureContext();
        this.stopDemo();
        this.stopMicrophone();
        this.element.pause();
        this.ensureMediaSource();
        if (this.objectURL) URL.revokeObjectURL(this.objectURL);
        this.objectURL = URL.createObjectURL(file);
        this.element.src = this.objectURL;
        this.element.load();
        this.source = "file";
        this.playing = false;
        /* The file name is only ever shown as text, but keep the stored value
           plain: strip the extension and collapse anything that could ever be
           read as markup before it reaches the studio. */
        this.title = labelFromFilename(file.name);
        const size = file.size ? ` · ${(file.size / 1024 / 1024).toFixed(1)} MB` : "";
        this.subtitle = `Local audio${size}`;
        this.pending = false;
        this.emit();
        await this.element.play();
      } catch (error) {
        this.pending = false;
        this.playing = false;
        this.emit();
        throw new Error(error && error.name === "NotAllowedError" ? "Press play to start this track." : "This audio file could not be opened. Try MP3, WAV, M4A or OGG.");
      }
    }

    async startMicrophone() {
      if (this.source === "microphone") {
        await this.toggle();
        return;
      }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error("Microphone input needs a browser with media device support and a secure connection.");
      }
      this.pending = true;
      this.emit();
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
          video: false,
        });
        await this.ensureContext();
        this.stopDemo();
        this.element.pause();
        this.stopMicrophone();
        this.microphoneStream = stream;
        this.microphoneSource = this.context.createMediaStreamSource(stream);
        this.microphoneSource.connect(this.analyser);
        this.microphoneSource.connect(this.recordingDestination);
        this.source = "microphone";
        this.playing = true;
        this.pending = false;
        this.title = "Microphone input";
        this.subtitle = "Live · on-device input";
        this.emit();
      } catch (error) {
        this.pending = false;
        if (this.source === "idle") this.playing = false;
        this.emit();
        if (error && (error.name === "NotAllowedError" || error.name === "SecurityError")) {
          throw new Error("Microphone access was blocked. Allow it in your browser settings and try again.");
        }
        if (error && error.name === "NotFoundError") throw new Error("No microphone was found on this device.");
        throw new Error("The microphone could not be started. Check your input device and try again.");
      }
    }

    stopMicrophone() {
      if (this.microphoneSource) {
        try { this.microphoneSource.disconnect(); } catch (_) { /* already disconnected */ }
        this.microphoneSource = null;
      }
      if (this.microphoneStream) {
        this.microphoneStream.getTracks().forEach((track) => track.stop());
        this.microphoneStream = null;
      }
      if (this.source === "microphone") this.playing = false;
    }

    async startDemo() {
      await this.ensureContext();
      if (this.demoPlaying) return;
      if (this.source !== "demo") {
        this.element.pause();
        this.stopMicrophone();
        this.demoElapsed = 0;
        this.step = 0;
      }
      this.source = "demo";
      this.playing = true;
      this.title = "Chromatic study";
      this.subtitle = "Built-in soundscape · 112 BPM";
      this.demoPlaying = true;
      this.demoStartedAt = this.context.currentTime;
      this.nextNoteTime = this.context.currentTime + 0.06;
      this.demoBus = this.context.createGain();
      this.demoBus.gain.setValueAtTime(0.0001, this.context.currentTime);
      this.demoBus.gain.exponentialRampToValueAtTime(0.7, this.context.currentTime + 0.08);
      this.demoBus.connect(this.master);
      this.scheduleDemo();
      this.demoTimer = window.setInterval(() => this.scheduleDemo(), 25);
      this.emit();
    }

    pauseDemo() {
      if (!this.demoPlaying) return;
      this.demoElapsed = this.currentTime();
      this.demoPlaying = false;
      this.playing = false;
      if (this.demoTimer) window.clearInterval(this.demoTimer);
      this.demoTimer = null;
      if (this.demoBus && this.context) {
        const oldBus = this.demoBus;
        oldBus.gain.cancelScheduledValues(this.context.currentTime);
        oldBus.gain.setTargetAtTime(0.0001, this.context.currentTime, 0.025);
        window.setTimeout(() => { try { oldBus.disconnect(); } catch (_) { /* disconnected */ } }, 300);
      }
      this.demoBus = null;
      this.emit();
    }

    stopDemo() {
      if (this.demoPlaying) {
        this.demoElapsed = this.currentTime();
        this.demoPlaying = false;
      }
      if (this.demoTimer) window.clearInterval(this.demoTimer);
      this.demoTimer = null;
      if (this.demoBus) {
        try { this.demoBus.disconnect(); } catch (_) { /* disconnected */ }
      }
      this.demoBus = null;
      if (this.source === "demo") this.playing = false;
    }

    makeNoise() {
      if (this.noiseBuffer) return this.noiseBuffer;
      const length = Math.floor(this.context.sampleRate * 0.5);
      this.noiseBuffer = this.context.createBuffer(1, length, this.context.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      return this.noiseBuffer;
    }

    envelope(gain, time, peak, attack, release) {
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), time + attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + attack + release);
    }

    kick(time) {
      const oscillator = this.context.createOscillator();
      const gain = this.context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(145, time);
      oscillator.frequency.exponentialRampToValueAtTime(43, time + 0.16);
      this.envelope(gain, time, 0.55, 0.004, 0.25);
      oscillator.connect(gain).connect(this.demoBus);
      oscillator.start(time);
      oscillator.stop(time + 0.3);
    }

    hat(time, open) {
      const source = this.context.createBufferSource();
      const filter = this.context.createBiquadFilter();
      const gain = this.context.createGain();
      source.buffer = this.makeNoise();
      filter.type = "highpass";
      filter.frequency.value = open ? 6200 : 7600;
      this.envelope(gain, time, open ? 0.042 : 0.026, 0.002, open ? 0.15 : 0.035);
      source.connect(filter).connect(gain).connect(this.demoBus);
      source.start(time);
      source.stop(time + (open ? 0.2 : 0.06));
    }

    snare(time) {
      const source = this.context.createBufferSource();
      const filter = this.context.createBiquadFilter();
      const gain = this.context.createGain();
      source.buffer = this.makeNoise();
      filter.type = "bandpass";
      filter.frequency.value = 1700;
      filter.Q.value = 0.65;
      this.envelope(gain, time, 0.11, 0.003, 0.12);
      source.connect(filter).connect(gain).connect(this.demoBus);
      source.start(time);
      source.stop(time + 0.17);
      const tone = this.context.createOscillator();
      const toneGain = this.context.createGain();
      tone.type = "triangle";
      tone.frequency.value = 185;
      this.envelope(toneGain, time, 0.045, 0.003, 0.08);
      tone.connect(toneGain).connect(this.demoBus);
      tone.start(time);
      tone.stop(time + 0.12);
    }

    bassNote(time, frequency, length) {
      const oscillator = this.context.createOscillator();
      const filter = this.context.createBiquadFilter();
      const gain = this.context.createGain();
      oscillator.type = "sawtooth";
      oscillator.frequency.value = frequency;
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(520, time);
      filter.frequency.exponentialRampToValueAtTime(150, time + length);
      filter.Q.value = 3.2;
      this.envelope(gain, time, 0.07, 0.012, length);
      oscillator.connect(filter).connect(gain).connect(this.demoBus);
      oscillator.start(time);
      oscillator.stop(time + length + 0.04);
    }

    pad(time, chord, length) {
      chord.forEach((frequency, index) => {
        const oscillator = this.context.createOscillator();
        const gain = this.context.createGain();
        const filter = this.context.createBiquadFilter();
        oscillator.type = index === 1 ? "sine" : "triangle";
        oscillator.frequency.value = frequency;
        oscillator.detune.value = (index - 1) * 4;
        filter.type = "lowpass";
        filter.frequency.value = 1100;
        gain.gain.setValueAtTime(0.0001, time);
        gain.gain.exponentialRampToValueAtTime(0.021, time + 0.35);
        gain.gain.setValueAtTime(0.021, time + Math.max(0.4, length - 0.55));
        gain.gain.exponentialRampToValueAtTime(0.0001, time + length);
        oscillator.connect(filter).connect(gain).connect(this.demoBus);
        oscillator.start(time);
        oscillator.stop(time + length + 0.03);
      });
    }

    bell(time, frequency) {
      const oscillator = this.context.createOscillator();
      const gain = this.context.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      this.envelope(gain, time, 0.028, 0.008, 0.55);
      oscillator.connect(gain).connect(this.demoBus);
      oscillator.start(time);
      oscillator.stop(time + 0.6);
    }

    scheduleDemo() {
      if (!this.demoPlaying || !this.demoBus) return;
      const secondsPerStep = 60 / 112 / 4;
      const bassPattern = { 0: 0, 3: 0, 6: 3, 8: 0, 11: 4, 14: 3 };
      const roots = [55, 43.65, 65.41, 49];
      const chords = [
        [220, 261.63, 329.63],
        [174.61, 220, 261.63],
        [261.63, 329.63, 392],
        [196, 246.94, 293.66],
      ];
      const melody = [440, 523.25, 659.25, 523.25, 392, 493.88, 587.33, 493.88];
      while (this.nextNoteTime < this.context.currentTime + 0.12) {
        const position = this.step % 16;
        const bar = Math.floor(this.step / 16) % 4;
        const time = this.nextNoteTime;
        if (position % 4 === 0) this.kick(time);
        if (position === 14 && bar === 3) this.kick(time);
        if (position === 4 || position === 12) this.snare(time);
        if (position % 2 === 0) this.hat(time, position === 14);
        if (Object.prototype.hasOwnProperty.call(bassPattern, position)) {
          const semitones = bassPattern[position];
          this.bassNote(time, roots[bar] * Math.pow(2, semitones / 12), secondsPerStep * (position % 4 === 0 ? 2.4 : 1.5));
        }
        if (position === 0) this.pad(time, chords[bar], secondsPerStep * 15.8);
        if (position % 4 === 2) this.bell(time, melody[(this.step / 2 + bar) % melody.length | 0]);
        this.nextNoteTime += secondsPerStep;
        this.step += 1;
      }
    }

    seek(fraction) {
      if (this.source !== "file" || !Number.isFinite(this.element.duration)) return;
      this.element.currentTime = clamp(fraction) * this.element.duration;
      this.emit();
    }

    recordingTracks() {
      return this.recordingDestination ? this.recordingDestination.stream.getAudioTracks() : [];
    }

    sample(dt, now) {
      const active = (this.source === "demo" && this.demoPlaying)
        || (this.source === "microphone" && this.playing)
        || (this.source === "file" && !this.element.paused);
      let target = { bass: 0, mid: 0, high: 0, level: 0 };
      let spectrumTarget = new Float32Array(32);

      if (active && this.analyser) {
        this.analyser.getByteFrequencyData(this.frequencyData);
        this.analyser.getByteTimeDomainData(this.timeData);
        const hzPerBin = this.context.sampleRate / this.analyser.fftSize;
        const averageBand = (low, high) => {
          const start = Math.max(1, Math.floor(low / hzPerBin));
          const end = Math.min(this.frequencyData.length - 1, Math.ceil(high / hzPerBin));
          let total = 0;
          for (let i = start; i <= end; i += 1) total += this.frequencyData[i];
          return total / Math.max(1, end - start + 1) / 255;
        };
        const bass = averageBand(35, 180);
        const mid = averageBand(180, 2200);
        const high = averageBand(2200, 10000);
        let sumSquares = 0;
        for (let i = 0; i < this.timeData.length; i += 4) {
          const value = (this.timeData[i] - 128) / 128;
          sumSquares += value * value;
        }
        const rms = Math.sqrt(sumSquares / (this.timeData.length / 4));
        target = {
          bass: clamp(bass * 1.8),
          mid: clamp(mid * 2.25),
          high: clamp(high * 3.2),
          level: clamp(rms * 3.2),
        };
        for (let i = 0; i < 32; i += 1) {
          const startFrequency = 35 * Math.pow(10000 / 35, i / 32);
          const endFrequency = 35 * Math.pow(10000 / 35, (i + 1) / 32);
          spectrumTarget[i] = clamp(averageBand(startFrequency, endFrequency) * 2.4);
        }
      } else {
        /* A restrained idle signal keeps the sculpture alive before audio starts. */
        const t = now / 1000;
        target = {
          bass: 0.13 + Math.sin(t * 0.73) * 0.035,
          mid: 0.085 + Math.sin(t * 0.51 + 1.4) * 0.022,
          high: 0.045 + Math.sin(t * 0.91 + 3.1) * 0.015,
          level: 0.09 + Math.sin(t * 0.62) * 0.02,
        };
        for (let i = 0; i < 32; i += 1) {
          spectrumTarget[i] = clamp(0.06 + (Math.sin(t * 0.7 + i * 0.46) + 1) * 0.035 * (1 - i / 45));
        }
      }

      Object.keys(this.smooth).forEach((key) => {
        const current = this.smooth[key];
        const tau = target[key] > current ? 0.055 : 0.18;
        this.smooth[key] += (target[key] - current) * (1 - Math.exp(-dt / tau));
      });
      for (let i = 0; i < 32; i += 1) {
        this.spectrum[i] += (spectrumTarget[i] - this.spectrum[i]) * (1 - Math.exp(-dt / 0.09));
      }
      return { ...this.smooth, spectrum: this.spectrum, active };
    }

    destroy() {
      this.stopDemo();
      this.stopMicrophone();
      this.element.pause();
      if (this.objectURL) URL.revokeObjectURL(this.objectURL);
      if (this.context) this.context.close().catch(() => {});
    }
  }

  window.ChromaAudio = ChromaAudio;
})();
