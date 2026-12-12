/* SPECTRUM BLOOM — React studio built from shadcn/ui primitives.
   React owns only the interface: transport, visual settings and display.
   The renderer (classic script) owns audio, the GIF plate and the canvas. */
import * as React from 'react';
import { createRoot } from 'react-dom/client';

import { Button } from '../components/ui/button.js';
import { Badge } from '../components/ui/badge.js';
import { Card, CardContent, CardFooter } from '../components/ui/card.js';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../components/ui/dialog.js';
import { Label } from '../components/ui/label.js';
import { Progress } from '../components/ui/progress.js';
import { Separator } from '../components/ui/separator.js';
import { Slider } from '../components/ui/slider.js';
import { Switch } from '../components/ui/switch.js';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs.js';
import { ToggleGroup, ToggleGroupItem } from '../components/ui/toggle-group.js';
import { TooltipProvider, Tooltip, TooltipTrigger, TooltipContent } from '../components/ui/tooltip.js';

const h = React.createElement;

/* The scene ships as an authored GIF; the studio only names it, the renderer
   owns the pixels. Keep this list in step with SpectrumBloomCore.SCENES. */
const SCENES = [
  { id: "bloom", title: "Spectrum bloom", meta: "800 × 600", blurb: "One ribbon of light, breathing with the low end." },
];
const SCENE_IDS = SCENES.map(scene => scene.id);
const { useState, useEffect, useCallback, useRef } = React;

const DEFAULTS = Object.freeze({
  reactivity: 1, bloom: 1, detail: 0.4, glow: 0.18, palette: 0, autoRotate: true,
  scene: "bloom",
});
const PALETTES = [
  { id: 0, name: "Spectrum", swatch: "conic-gradient(from 25deg, #ff4848, #ff9e36, #f2df52, #42d987, #31cbd1, #5368ee, #a650d5, #ff4848)" },
  { id: 1, name: "Acid", swatch: "conic-gradient(from 25deg, #e9ff55, #8cf84d, #22d986, #25e8cc, #d8ff61, #e9ff55)" },
  { id: 2, name: "Heat", swatch: "conic-gradient(from 25deg, #ffcc59, #ff7a36, #fa364e, #c12b79, #ff784f, #ffcc59)" },
  { id: 3, name: "Glacier", swatch: "conic-gradient(from 25deg, #a6f5ef, #4cc8ed, #5376e9, #9a66da, #5ed5e7, #a6f5ef)" },
];
const STORAGE_KEY = "chroma.bloom.settings.v1";

const formatNumber = (value, digits = 2) => `${Number(value).toFixed(digits)}×`;
const formatPercent = value => `${Math.round(value * 100)}%`;
const formatTime = seconds => {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};

function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (!saved || typeof saved !== "object") return { ...DEFAULTS };
    const next = { ...DEFAULTS };
    ["reactivity", "bloom"].forEach(key => {
      if (Number.isFinite(saved[key])) next[key] = Math.min(2, Math.max(0, saved[key]));
    });
    ["detail", "glow"].forEach(key => {
      if (Number.isFinite(saved[key])) next[key] = Math.min(1, Math.max(0, saved[key]));
    });
    if (Number.isInteger(saved.palette) && saved.palette >= 0 && saved.palette < PALETTES.length) next.palette = saved.palette;
    if (typeof saved.autoRotate === "boolean") next.autoRotate = saved.autoRotate;
    /* Remember the chosen scene, but never let a stale id win. */
    if (typeof saved.scene === "string" && SCENE_IDS.includes(saved.scene)) next.scene = saved.scene;
    return next;
  } catch (_) {
    return { ...DEFAULTS };
  }
}

function persist(settings) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(settings)); } catch (_) { /* private mode */ }
}

const Icon = props => h("svg", { "aria-hidden": "true", ...props });

function ControlSlider({ id, label, hint, value, min, max, step, valueText, onChange }) {
  return h("div", { className: "bloom-control" },
    h("div", { className: "bloom-control-head" },
      h(Label, { htmlFor: `${id}-slider` }, label),
      h("output", { className: "bloom-control-value" }, valueText)),
    h(Slider, {
      id: `${id}-slider`, value, min: Math.round(min * 100), max: Math.round(max * 100), step: Math.round(step * 100),
      label, valueText,
      onValueChange: values => onChange(values[0] / 100),
    }),
    hint ? h("p", { className: "bloom-control-hint" }, hint) : null);
}

function Transport({ state, onToggle, onSeek, volume, onVolume, onMute, onMicrophone, onOpenFile, reducedMotion }) {
  const fraction = state.seekable && state.duration > 0 ? state.currentTime / state.duration : 0;
  const fileButton = h(TooltipProvider, null,
    h(Tooltip, null,
      h(TooltipTrigger, { asChild: true },
        h(Button, { variant: "ghost", size: "icon", className: "bloom-icon-btn", onClick: onOpenFile, "aria-label": "Choose an audio file" },
          h(Icon, { width: 17, height: 17, viewBox: "0 0 24 24" },
            h("path", { d: "M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5M5 14v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4" })))),
      h(TooltipContent, null, "Add audio")));
  const endActions = h(TooltipProvider, null,
    h(Tooltip, null,
      h(TooltipTrigger, { asChild: true },
        h(Button, {
          variant: state.source === "microphone" ? "secondary" : "ghost", size: "icon",
          className: `bloom-icon-btn${state.source === "microphone" ? " is-live" : ""}`,
          onClick: onMicrophone, disabled: state.pending, "aria-pressed": state.source === "microphone",
          "aria-label": state.source === "microphone" ? "Stop microphone input" : "Use microphone input",
        }, h(Icon, { width: 17, height: 17, viewBox: "0 0 24 24" },
          h("rect", { x: 9, y: 3, width: 6, height: 12, rx: 3 }),
          h("path", { d: "M5 11a7 7 0 0 0 14 0M12 18v3m-3 0h6" })))),
      h(TooltipContent, null, state.source === "microphone" ? "Stop microphone" : "Use microphone")),
    h(Tooltip, null,
      h(TooltipTrigger, { asChild: true },
        h(Button, { variant: "ghost", size: "icon", className: "bloom-icon-btn", onClick: onMute, "aria-label": volume > 0 ? "Mute" : "Unmute" },
          h(Icon, { width: 17, height: 17, viewBox: "0 0 24 24" },
            h("path", { d: "M5 10v4h3l4 3V7l-4 3H5Z" }),
            volume > 0
              ? h("path", { d: "M15 9a5 5 0 0 1 0 6M17.5 6a8.5 8.5 0 0 1 0 12" })
              : h("path", { d: "m14 9 5 6m0-6-5 6" })))),
      h(TooltipContent, null, volume > 0 ? "Mute" : "Unmute")));

  return h(Card, { className: "bloom-transport", id: "transport" },
    h(CardContent, { className: "bloom-transport-inner" },
      h("div", { className: "bloom-track" },
        h("div", { className: `bloom-track-art${state.playing ? " is-playing" : ""}`, "aria-hidden": "true" },
          h("span", { className: "bloom-track-ring" }),
          h("span", { className: "bloom-track-ring" }),
          h("span", { className: "bloom-track-ring" })),
        h("div", { className: "bloom-track-copy" },
          h("div", { className: "bloom-track-title-row" },
            h("strong", { id: "trackTitle" }, state.title),
            state.source === "microphone" ? h(Badge, { variant: "secondary" }, "Live") : null,
            state.source === "file" ? h(Badge, { variant: "outline" }, "Local file") : null,
            state.source === "demo" ? h(Badge, { variant: "outline" }, "Demo") : null),
          h("span", { id: "trackSubtitle" }, state.subtitle)),
        fileButton)),
    h(CardContent, { className: "bloom-transport-inner" },
      h("button", {
        type: "button", id: "playButton",
        className: `bloom-play${state.playing ? " is-playing" : ""}`,
        onClick: onToggle, disabled: state.pending,
        "aria-label": state.pending ? "Loading audio" : state.playing ? "Pause" : "Play",
        title: "Play / pause · Space",
      },
        state.pending
          ? h("span", { className: "bloom-spinner", "aria-hidden": "true" })
          : h(Icon, { width: 20, height: 20, viewBox: "0 0 24 24" },
            state.playing
              ? h("path", { d: "M9 6v12M15 6v12", stroke: "currentColor", strokeWidth: 2.4, fill: "none", strokeLinecap: "round" })
              : h("path", { d: "m9 6 9 6-9 6Z", fill: "currentColor", stroke: "none" }))),
      h("span", { className: "bloom-time", id: "currentTime" }, state.source === "microphone" ? "LIVE" : formatTime(state.currentTime)),
      h("div", { className: "bloom-timeline" },
        h(Slider, {
          id: "timeline", value: Math.round(fraction * 1000), min: 0, max: 1000, step: 1,
          label: "Track position", disabled: !state.seekable,
          valueText: `${formatTime(state.currentTime)} of ${formatTime(state.duration)}`,
          onValueChange: values => onSeek(values[0] / 1000),
        })),
      h("span", { className: "bloom-time", id: "duration" },
        state.source === "file" ? formatTime(state.duration) : state.source === "microphone" ? "MIC" : "LIVE")),
    h(CardContent, { className: "bloom-transport-inner bloom-transport-end" },
      h("span", { className: "bloom-reading" },
        h(Icon, { width: 14, height: 14, viewBox: "0 0 24 24" },
          h("path", { d: "M3 12h2l2-6 3 12 3-14 3 14 2-6h3" })),
        h("span", null, reducedMotion ? "Reduced motion respected" : "Reference 2.64 s loop")),
      endActions,
      h("div", { className: "bloom-volume" },
        h(Slider, {
          id: "volume", value: Math.round(volume * 100), min: 0, max: 100, step: 1,
          label: "Volume", valueText: `${Math.round(volume * 100)}%`,
          onValueChange: values => onVolume(values[0] / 100),
        })),
      h("span", { className: "bloom-drop-hint" }, "Drop an MP3, WAV, M4A, FLAC or OGG anywhere")));
}

function PalettePicker({ palette, onChange }) {
  return h("div", { className: "bloom-palettes", role: "group", "aria-label": "Colourway" },
    PALETTES.map(entry => h("button", {
      key: entry.id, type: "button",
      className: `bloom-palette${palette === entry.id ? " is-active" : ""}`,
      "data-palette": entry.id, "data-name": entry.name,
      "aria-pressed": palette === entry.id, "aria-label": `${entry.name} colourway`,
      onClick: () => onChange(entry.id),
    },
      h("span", { className: "bloom-swatch", style: { background: entry.swatch } },
        h(Icon, { width: 13, height: 13, viewBox: "0 0 24 24" }, h("path", { d: "m5 12 4.5 4.5L19 7" }))),
      h("small", null, entry.name))));
}

function Studio({ initialSettings }) {
  const [settings, setSettings] = useState(initialSettings);
  const [sceneId, setSceneId] = useState(
    () => (SCENE_IDS.includes(initialSettings.scene) ? initialSettings.scene : DEFAULTS.scene),
  );
  const [audio, setAudioState] = useState({ source: "idle", playing: false, pending: false, title: "Chromatic study", subtitle: "Built-in soundscape · 112 BPM", duration: 0, currentTime: 0, seekable: false });
  const [volume, setVolume] = useState(0.72);
  const [previousVolume, setPreviousVolume] = useState(0.72);
  const [spectrum, setSpectrum] = useState(() => new Array(32).fill(0.04));
  const [display, setDisplay] = useState({ fps: 0, mode: "loading", ready: false, frames: 0, loop: 0 });
  const [helpOpen, setHelpOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(0);
  const seekRef = useRef(false);
  const settingsRef = useRef(settings);

  const api = () => window.spectrumBloom;

  useEffect(() => { settingsRef.current = settings; persist(settings); }, [settings]);
  useEffect(() => {
    /* Apply persisted settings before the canvas is announced, so the renderer
       attaches straight onto the scene the user last chose instead of flashing
       the default and then swapping. apply() is the only hook that can switch
       the scene, and it is idempotent. */
    const studio = api();
    if (studio) {
      studio.apply(settingsRef.current);
      studio.setVolume(volume);
      window.dispatchEvent(new CustomEvent("spectrum-bloom-mounted"));
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const showToast = useCallback((message, error = false) => {
    window.clearTimeout(toastTimer.current);
    setToast({ message, error });
    toastTimer.current = window.setTimeout(() => setToast(null), error ? 4600 : 2800);
  }, []);

  useEffect(() => {
    const studio = api();
    if (!studio) {
      showToast("The visualiser could not start. Reload the page to try again.", true);
      return undefined;
    }
    const offAudio = studio.onAudio(state => {
      setAudioState(state);
      if (!studio.isPlaying?.() && state.source === "microphone") setAudioState(current => ({ ...current, source: state.source }));
    });
    const offVolume = studio.onVolume(value => { setVolume(value); if (value > 0) setPreviousVolume(value); });
    const offDisplay = studio.onDisplay(next => setDisplay(next));
    const offSpectrum = studio.onSpectrum(values => setSpectrum(Array.from(values)));
    const offToast = studio.onToast((message, error) => showToast(message, error));
    const offHelp = studio.onHelp(() => setHelpOpen(true));
    /* A scene can change from the picker or from any imperative call; the
       heading, reference readout and picker all follow the bridge. */
    const offScene = studio.onScene?.(next => {
      if (!next?.id) return;
      setSceneId(next.id);
      setSettings(current => (current.scene === next.id ? current : { ...current, scene: next.id }));
    });
    studio.apply(settingsRef.current);
    studio.setVolume(volume);
    setAudioState(studio.getState());
    return () => { offAudio?.(); offVolume?.(); offDisplay?.(); offSpectrum?.(); offToast?.(); offHelp?.(); offScene?.(); studio.detach?.(); };
  }, [showToast]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { api()?.apply(settings); }, [settings]);

  /* Scene switching is deliberately separate from the visual settings: it swaps
     the reference GIF, not the treatment applied to it. */
  const chooseScene = useCallback(id => {
    setSceneId(id);
    setSettings(current => ({ ...current, scene: id }));
    api()?.setScene(id);
  }, []);

  const update = useCallback((key, value) => setSettings(current => ({ ...current, [key]: value })), []);
  const reset = useCallback(() => {
    setSettings({ ...DEFAULTS });
    api()?.resetView();
    showToast("Visual settings restored.");
  }, [showToast]);

  const toggle = useCallback(async () => {
    try { await api()?.toggle(); }
    catch (error) { showToast(error?.message || "Audio playback could not be started.", true); }
  }, [showToast]);
  const chooseFile = useCallback(() => api()?.openFilePicker(), []);
  const toggleMic = useCallback(async () => {
    try {
      await api()?.toggleMicrophone();
      if (api()?.getState().source === "microphone") showToast("Microphone live — make some noise.");
      else showToast("Microphone stopped. Press play for the demo.");
    } catch (error) { showToast(error?.message || "The microphone could not be started.", true); }
  }, [showToast]);
  const changeVolume = useCallback(value => { api()?.setVolume(value); setVolume(value); if (value > 0) setPreviousVolume(value); }, []);
  const mute = useCallback(() => { changeVolume(volume > 0 ? 0 : previousVolume || 0.72); }, [changeVolume, previousVolume, volume]);
  const seek = useCallback(fraction => { seekRef.current = true; api()?.seek(fraction); window.setTimeout(() => { seekRef.current = false; }, 220); }, []);

  useEffect(() => {
    const onKey = event => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const tag = event.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || event.target?.isContentEditable) return;
      if (event.code === "Space" && tag !== "BUTTON" && tag !== "A") { event.preventDefault(); toggle(); }
      else if (event.key.toLowerCase() === "h") { event.preventDefault(); api()?.toggleFocus(); }
      else if (event.key.toLowerCase() === "f") { event.preventDefault(); api()?.toggleFullscreen(); }
      else if (event.key.toLowerCase() === "r") { event.preventDefault(); reset(); }
      else if (event.key === "Escape" && document.body.classList.contains("focus-mode")) api()?.setFocus(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [reset, toggle]);

  const paletteName = PALETTES[settings.palette]?.name || "Spectrum";
  const loopProgress = Math.round(display.loop * 100);
  const scene = SCENES.find(entry => entry.id === sceneId) || SCENES[0];
  const sceneIndex = SCENES.findIndex(entry => entry.id === scene.id) + 1;

  return h(TooltipProvider, { delayDuration: 250 },
    h("div", { className: "bloom-app" },
      h("header", { className: "bloom-topbar" },
        h("div", { className: "bloom-brand" },
          h("span", { className: "bloom-brand-mark", "aria-hidden": "true" }, h("i"), h("i"), h("i")),
          h(Button, { asChild: true, variant: "ghost", size: "sm", className: "bloom-brand-link" },
            h("a", { href: "./index.html", "aria-label": "Spectrum Bloom home" }, "CHROMA")),
          h(Badge, { variant: "outline", className: "bloom-edition" }, "LAB / 02")),
        h("div", { className: "bloom-status", role: "status" },
          h("span", { className: "bloom-status-dot", "aria-hidden": "true" }),
          h("span", null, audio.playing ? "AUDIO REACTIVE · LIVE" : "AUDIO REACTIVE · READY")),
        h("div", { className: "bloom-topbar-actions" },
          h(Button, { asChild: true, variant: "ghost", size: "sm" }, h("a", { href: "./editor.html" }, "Lyric editor ↗")),
          h(Button, { variant: "outline", size: "sm", onClick: chooseFile },
            h(Icon, { width: 15, height: 15, viewBox: "0 0 24 24" }, h("path", { d: "M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5M5 14v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4" })), "Add audio"),
          h(Button, { variant: "secondary", size: "sm", onClick: toggleMic, "aria-pressed": audio.source === "microphone" },
            h(Icon, { width: 15, height: 15, viewBox: "0 0 24 24" }, h("rect", { x: 9, y: 3, width: 6, height: 12, rx: 3 }), h("path", { d: "M5 11a7 7 0 0 0 14 0M12 18v3m-3 0h6" })),
            audio.source === "microphone" ? "Stop mic" : "Microphone"),
          h(Button, { variant: "primary", size: "sm", onClick: () => setHelpOpen(true), className: "bloom-help-btn" }, "How it works"))),

      h("main", { className: "bloom-main" },
        h("section", { className: "bloom-stage", id: "visualStage", "aria-label": "Audio-reactive spectrum bloom" },
          h("canvas", { id: "chromaCanvas", "aria-label": "Audio-reactive chromatic bloom sculpture" }),
          h("div", { className: "bloom-stage-grain", "aria-hidden": "true" }),
          h("div", { className: "bloom-stage-heading" },
            h("div", { className: "bloom-kicker" }, h("span", null, "SCENE"), h("b", null, String(sceneIndex).padStart(3, "0"))),
            h("h1", null, scene.title),
            h("p", null, scene.blurb)),
          h("div", { className: "bloom-render-status" },
            h("span", { className: "bloom-render-top" }, h("i", null), h("b", { id: "sourceStatus" }, audio.source === "microphone" ? "MIC LIVE" : audio.playing ? "AUDIO PLAYING" : "DEMO READY")),
            h("span", { id: "engineStatus" }, display.mode === "canvas" ? "CANVAS / 2D" : display.mode === "webgl" ? "WEBGL / GLSL" : "LOADING")),
          h("div", { className: "bloom-axis bloom-axis-left", "aria-hidden": "true" }, "BLOOM"),
          h("div", { className: "bloom-axis bloom-axis-right", "aria-hidden": "true" }, "FLOW"),
          h("div", { className: "bloom-stage-bottom" },
            h("div", { className: "bloom-render-details" },
              h("span", null, `REFERENCE ${scene.meta} · ${display.frames || "—"} FRAMES`),
              h("span", { id: "loopReadout" }, `LOOP ${String(loopProgress).padStart(3, "0")}%`)),
            h("div", { className: "bloom-drag-hint" },
              h(Icon, { width: 13, height: 13, viewBox: "0 0 24 24" }, h("rect", { x: 7, y: 3, width: 10, height: 18, rx: 5 }), h("path", { d: "M12 6v4" })),
              h("span", null, "Drag to rotate"), h("i", null), h("span", null, "Scroll to zoom")),
            h(Button, { variant: "ghost", size: "icon-sm", className: "bloom-icon-btn", onClick: () => setHelpOpen(true), "aria-label": "Help" },
              h(Icon, { width: 15, height: 15, viewBox: "0 0 24 24" }, h("circle", { cx: 12, cy: 12, r: 9 }), h("path", { d: "M9.8 9a2.4 2.4 0 0 1 4.65.8c0 1.8-2.45 2-2.45 3.7M12 17h.01" }))))),

        h("aside", { className: "bloom-panel", "aria-label": "Visual controls" },
          h("div", { className: "bloom-panel-heading" },
            h("div", null,
              h("span", { className: "bloom-eyebrow" }, "THE PLAYGROUND"),
              h("h2", null, "Shape the feeling.")),
            h(Button, { variant: "ghost", size: "icon-sm", onClick: reset, "aria-label": "Reset visual settings" },
              h(Icon, { width: 15, height: 15, viewBox: "0 0 24 24" }, h("path", { d: "M4 4v6h6M5.2 15a7.5 7.5 0 1 0 .7-7.8L4 10" })))),

          SCENES.length > 1
            ? h(ToggleGroup, {
              type: "single", value: sceneId, onValueChange: value => { if (value) chooseScene(value); },
              className: "bloom-scenes", "aria-label": "Choose a scene",
            },
              SCENES.map(entry => h(ToggleGroupItem, { key: entry.id, value: entry.id, className: "bloom-scene" },
                h("span", { className: "bloom-scene-title" }, entry.title),
                h("span", { className: "bloom-scene-meta" }, entry.meta))))
            : null,

          h(Tabs, { defaultValue: "tone", className: "bloom-tabs" },
            h(TabsList, { "aria-label": "Control groups" },
              h(TabsTrigger, { value: "tone" }, "Tone"),
              h(TabsTrigger, { value: "look" }, "Look"),
              h(TabsTrigger, { value: "signal" }, "Signal")),
            h(TabsContent, { value: "tone", className: "bloom-tab-body" },
              h(ControlSlider, { id: "reactivity", label: "Audio reactivity", value: settings.reactivity, min: 0, max: 2, step: 0.01,
                valueText: formatNumber(settings.reactivity), hint: "How hard sound drives the bloom.",
                onChange: value => update("reactivity", value) }),
              h(ControlSlider, { id: "bloom", label: "Bloom amount", value: settings.bloom, min: 0, max: 2, step: 0.01,
                valueText: formatNumber(settings.bloom), hint: "Bass climbs the reference's lace. 0 holds the calm dome.",
                onChange: value => update("bloom", value) }),
              h("div", { className: "bloom-switch-row" },
                h("div", null, h(Label, { htmlFor: "autoRotate" }, "Auto-rotate"), h("small", null, "Slow orbital drift of the ribbon")),
                h(Switch, { id: "autoRotate", checked: settings.autoRotate, onCheckedChange: value => update("autoRotate", value) }))),
            h(TabsContent, { value: "look", className: "bloom-tab-body" },
              h("div", { className: "bloom-field" },
                h("div", { className: "bloom-control-head" },
                  h(Label, null, "Colourway"), h("output", { className: "bloom-control-value" }, paletteName)),
                h(PalettePicker, { palette: settings.palette, onChange: value => update("palette", value) })),
              h(ControlSlider, { id: "detail", label: "Ribbon detail", value: settings.detail, min: 0, max: 1, step: 0.01,
                valueText: formatPercent(settings.detail), hint: "Warp the lace; 40% matches the reference.",
                onChange: value => update("detail", value) }),
              h(ControlSlider, { id: "glow", label: "Edge glow", value: settings.glow, min: 0, max: 1, step: 0.01,
                valueText: formatPercent(settings.glow), hint: "Treble-lit highlight around the dome.",
                onChange: value => update("glow", value) })),
            h(TabsContent, { value: "signal", className: "bloom-tab-body" },
              h("div", { className: "bloom-signal-head" },
                h(Label, null, "Input spectrum"), h(Badge, { variant: "outline" }, audio.playing ? "Live" : "Idle")),
              h("div", { className: `bloom-graph${audio.playing ? " is-live" : ""}`, id: "frequencyGraph", "aria-hidden": "true" },
                spectrum.map((value, index) => h("i", { key: index, style: { height: `${Math.max(3, Math.min(100, value * 100))}%` } }))),
              h("div", { className: "bloom-graph-scale", "aria-hidden": "true" }, h("span", null, "LOW"), h("span", null, "MID"), h("span", null, "HIGH")),
              h("dl", { className: "bloom-readouts" },
                h("div", null, h("dt", null, "Render"), h("dd", { id: "fpsCounter" }, display.fps ? `${display.fps} fps` : "—")),
                h("div", null, h("dt", null, "Reference"), h("dd", null, `${display.frames || 88} frames`)),
                h("div", null, h("dt", null, "Loop"), h("dd", null, display.loopSeconds ? `${display.loopSeconds.toFixed(2)} s` : "—")),
                h("div", null, h("dt", null, "Renderer"), h("dd", null, display.mode === "canvas" ? "Canvas 2D" : display.ready ? "WebGL" : "Booting"))),
              h(Progress, { value: loopProgress, "aria-label": "Reference loop position", className: "bloom-loop-progress" }),
              h("p", { className: "bloom-signal-note" }, "Audio is analysed on the device. Nothing is uploaded; the microphone is never routed to your speakers.")))),

          h(CardFooter, { className: "bloom-panel-footer" },
            h("span", { className: "bloom-status-dot", "aria-hidden": "true" }),
            h("span", null, display.ready ? "Reference online" : "Loading reference…"),
            SCENES.length > 1
              ? h(React.Fragment, null,
                h(Separator, { orientation: "vertical" }),
                h("span", null, `SCENE ${String(sceneIndex).padStart(2, "0")} — ${String(SCENES.length).padStart(2, "0")}`))
              : null))),

      h("div", { className: "bloom-transport-wrap" },
        h(Transport, {
          state: audio, onToggle: toggle, onSeek: seek, volume, onVolume: changeVolume,
          onMute: mute, onMicrophone: toggleMic, onOpenFile: chooseFile,
          onDrop: chooseFile, reducedMotion: api()?.reducedMotion || false,
        })),

      h("footer", { className: "bloom-footer" },
        h("span", null, "AN EXPERIMENT IN SOUND & COLOUR"),
        h("span", null, "SPACE TO PLAY", h("i", null, "·"), "R TO RESET", h("i", null, "·"), "F FOR FULLSCREEN")),

      h(Dialog, { open: helpOpen, onOpenChange: setHelpOpen },
        h(DialogContent, { className: "bloom-dialog" },
          h(DialogTitle, { className: "bloom-dialog-title" }, "Make some noise."),
          h(DialogDescription, { className: "bloom-dialog-intro" },
            "Spectrum Bloom keeps the supplied GIF as its engine: the arch's own liquid lace is the instrument. Bass climbs the bloom, mids twist the ribs and treble lights the rim."),
          h("ol", { className: "bloom-dialog-steps" },
            [["01", "Bring your own track", "Add or drop an MP3, WAV, M4A, FLAC or OGG. Your audio stays on your device."],
             ["02", "Go live", "Connect your microphone and make sound. Nothing is uploaded or played back."],
             ["03", "Just press play", "No track handy? The built-in generative soundscape is ready when you are."],
             ["04", "Keep it faithful", "Push Bloom amount to 0 and reactivity down for the untouched reference motion."]]
              .map(([step, title, copy]) => h("li", { key: step }, h("span", null, step), h("div", null, h("strong", null, title), h("p", null, copy))))),
          h("div", { className: "bloom-shortcuts" },
            [["Play / pause", "Space"], ["Reset", "R"], ["Focus mode", "H"], ["Fullscreen", "F"]]
              .map(([action, key]) => h("span", { key }, action, h("kbd", null, key)))),
          h(Button, { variant: "primary", className: "bloom-dialog-cta", onClick: () => setHelpOpen(false) },
            "Let’s make waves",
            h(Icon, { width: 16, height: 16, viewBox: "0 0 24 24" }, h("path", { d: "M5 12h14m-5-5 5 5-5 5" }))))),

      h("div", { className: `bloom-toast${toast ? " is-visible" : ""}${toast?.error ? " is-error" : ""}`, role: "status", "aria-live": "polite" },
        h("span", { className: "bloom-status-dot", "aria-hidden": "true" }),
        h("span", { id: "toastMessage" }, toast?.message || "")),

      h("div", { className: "bloom-focus-exit" },
        h(Button, { variant: "secondary", size: "sm", onClick: () => api()?.setFocus(false) },
          h(Icon, { width: 15, height: 15, viewBox: "0 0 24 24" }, h("path", { d: "M4 9V5a1 1 0 0 1 1-1h4m6 0h4a1 1 0 0 1 1 1v4M4 15v4a1 1 0 0 0 1 1h4m6 0h4a1 1 0 0 0 1-1v-4M9 12h6" })),
          "Exit focus", h("kbd", null, "esc"))));
}

function mount() {
  const root = document.getElementById("bloomRoot");
  if (!root) return;
  createRoot(root).render(h(Studio, { initialSettings: loadSettings() }));
  document.documentElement.classList.add("bloom-react-ready");
  /* The renderer waits for this event (or the DOM) before creating its canvas. */
  window.requestAnimationFrame(() => window.dispatchEvent(new CustomEvent("spectrum-bloom-mounted")));
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount, { once: true });
else mount();
