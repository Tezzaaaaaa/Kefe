/* Settings UI built with shadcn/ui components; window.kefeSettings remains the store. */
import * as React from "react";
import { createRoot } from "react-dom/client";
import { renderKefeIcon } from "../app/ui/icons.js";
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from "../components/ui/accordion.js";
import { Button } from "../components/ui/button.js";
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogDescription } from "../components/ui/dialog.js";
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "../components/ui/select.js";
import { Slider } from "../components/ui/slider.js";
import { Switch } from "../components/ui/switch.js";

const h = React.createElement;
const GROUP_ICONS = { "title-card": "disc", lyrics: "list-music", engine: "gauge", defaults: "sliders", playback: "play", visuals: "sparkles", export: "download" };
const slugify = value => String(value || "group").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
function icon(name, className) {
  return h("span", { className, "aria-hidden": true, dangerouslySetInnerHTML: { __html: renderKefeIcon(name, "", 15, 1.9) } });
}
function formatValue(item, value) {
  if (typeof item.fmt === "function") return item.fmt(Number(value));
  if (item.key === "fftPower") return String(Math.pow(2, Number(value) || 11));
  if (typeof item.format === "function") return item.format(value);
  return `${value}${item.unit || ""}`;
}
function normalizeOptions(options) {
  return (options || []).map(opt => Array.isArray(opt)
    ? { value: String(opt[0]), label: String(opt[1] ?? opt[0]) }
    : opt && typeof opt === "object"
      ? { value: String(opt.value), label: String(opt.label ?? opt.value) }
      : { value: String(opt), label: String(opt) });
}

function SettingsRow({ item, api, container }) {
  const value = api.get(item.key);
  const hint = item.hint || item.description;
  const copy = h("div", { className: "shad-setting-copy" },
    h("div", { className: "shad-setting-label" }, item.label),
    hint && h("div", { className: "shad-setting-hint" }, hint));
  let control;
  if (item.type === "range") {
    control = h(React.Fragment, null,
      h("div", { className: "shad-setting-slider-top" }, copy,
        h("output", { className: "shad-setting-value" }, formatValue(item, value))),
      h(Slider, { min: item.min, max: item.max, step: item.step, value: Number(value), label: item.label,
        onValueChange: ([next]) => api.set(item.key, next) }));
  } else if (item.type === "toggle" || item.type === "boolean") {
    control = h(React.Fragment, null, copy, h(Switch, { checked: Boolean(value), "aria-label": item.label,
      onCheckedChange: next => api.set(item.key, next) }));
  } else if (item.type === "select") {
    const options = normalizeOptions(item.options);
    control = h(React.Fragment, null, copy, h("div", { className: "shad-select-wrap" },
      h(Select, { value: String(value ?? ""), onValueChange: next => api.set(item.key, next) },
        h(SelectTrigger, { "aria-label": item.label }, h(SelectValue)),
        h(SelectContent, { container }, options.map(option => h(SelectItem, { key: option.value, value: option.value }, option.label))))));
  }
  return h("div", { className: `shad-setting-row shad-setting-row--${item.type}${item.type === "range" ? " shad-setting-row--slider" : ""}` }, control);
}

function LyricsSettings({ container }) {
  const readStudio = () => window.kefeLyricStudio?.settings?.() || { mode: "line", chunk: 3, caseMode: "asis", alignment: "justify" };
  const [prefs, setPrefs] = React.useState(readStudio);
  const readEnabled = () => document.getElementById("lyricsEnabledToggle")?.getAttribute("aria-checked") !== "false";
  const [enabled, setEnabled] = React.useState(readEnabled);
  React.useEffect(() => {
    const sync = () => setPrefs(readStudio());
    const onToggle = () => setEnabled(readEnabled());
    window.addEventListener("kefe-lyric-studio-changed", sync);
    const nativeToggle = document.getElementById("lyricsEnabledToggle");
    nativeToggle?.addEventListener("click", onToggle);
    return () => {
      window.removeEventListener("kefe-lyric-studio-changed", sync);
      nativeToggle?.removeEventListener("click", onToggle);
    };
  }, []);
  const update = patch => {
    const next = window.kefeLyricStudio?.applySettings?.({ ...prefs, ...patch });
    setPrefs(next || { ...prefs, ...patch });
  };
  const modeOptions = [
    { value: "line", label: "Line — one complete line" },
    { value: "word", label: "Word — one word at a time" },
    { value: "chunk", label: "Chunk — short word groups" }
  ];
  const caseOptions = [
    { value: "asis", label: "As written" },
    { value: "upper", label: "UPPERCASE" },
    { value: "lower", label: "lowercase" },
    { value: "title", label: "Title Case" },
    { value: "sentence", label: "Sentence case" }
  ];
  const alignmentOptions = [
    { value: "left", label: "Left" }, { value: "center", label: "Centre" },
    { value: "right", label: "Right" }, { value: "justify", label: "Justify" }
  ];
  const select = (label, hint, value, options, onChange) => h("div", { className: "shad-lyrics-control" },
    h("div", { className: "shad-setting-copy" },
      h("div", { className: "shad-setting-label" }, label),
      h("div", { className: "shad-setting-hint" }, hint)),
    h("div", { className: "shad-select-wrap" },
      h(Select, { value, onValueChange: onChange },
        h(SelectTrigger, { "aria-label": label }, h(SelectValue)),
        h(SelectContent, { container }, options.map(option =>
          h(SelectItem, { key: option.value, value: option.value }, option.label)))));
  const nativeToggle = document.getElementById("lyricsEnabledToggle");
  return h("section", { className: "shad-lyrics-settings", "aria-labelledby": "shad-lyrics-settings-title" },
    h("div", { className: "shad-lyrics-settings-heading" },
      h("div", null,
        h("h3", { id: "shad-lyrics-settings-title" }, "Lyrics"),
        h("p", null, "Choose how KEFE prepares, times, displays and exports your lyrics."))),
    h("div", { className: "shad-toolbar-pref-row" },
      h("div", null,
        h("div", { className: "shad-setting-label" }, "Show lyrics"),
        h("div", { className: "shad-setting-hint" }, "Turn the lyric layer on or off in the preview and export.")),
      h(Switch, { checked: enabled, "aria-label": "Show lyrics", onCheckedChange: value => {
        const control = document.getElementById("lyricsEnabledToggle");
        if (control && readEnabled() !== value) control.click();
        setEnabled(readEnabled());
      } })),
    select("Display mode", "Line shows a full line; Word reveals one word; Chunk reveals short phrases. Apple Lyrics always keeps its own line-by-line timing.", prefs.mode, modeOptions, value => update({ mode: value })),
    prefs.mode === "chunk" && h("div", { className: "shad-lyrics-control shad-lyrics-range" },
      h("div", { className: "shad-setting-slider-top" },
        h("div", { className: "shad-setting-copy" },
          h("div", { className: "shad-setting-label" }, "Words per chunk"),
          h("div", { className: "shad-setting-hint" }, "Set how many words appear together.")),
        h("output", { className: "shad-setting-value" }, String(prefs.chunk))),
      h(Slider, { min: 2, max: 8, step: 1, value: prefs.chunk, label: "Words per chunk", onValueChange: ([value]) => update({ chunk: value }) })),
    select("Text case", "Change letter casing without editing the original lyric text.", prefs.caseMode, caseOptions, value => update({ caseMode: value })),
    select("Lyrics text alignment", "Controls alignment in the editable lyrics text area.", prefs.alignment, alignmentOptions, value => update({ alignment: value })),
    h("div", { className: "shad-lyrics-guide" },
      h("h4", null, "How KEFE handles lyrics"),
      h("p", null, h("strong", null, "Find lyrics. "), "KEFE searches LRCLIB for synchronised lyrics using the track title and artist, with album and duration when available. Only results containing timed lyrics are accepted."),
      h("p", null, h("strong", null, "Bring your own. "), "Upload timed LRC or TTML/XML files, or paste lyrics into the editor. LRC timestamps and enhanced word timestamps are retained when present."),
      h("p", null, h("strong", null, "Timing. "), "Untimed pasted lines receive estimated timing. Auto-sync analyses the song and matches recognised words to your lyrics; you can correct line and word timings in the Timing editor before export."),
      h("p", null, h("strong", null, "Display and export. "), "KEFE uses the same lyric data for the preview and export. Line, Word, Chunk and text-case preferences shape supported effects; Apple Lyrics stays line-by-line. Timings can be exported as LRC, SRT or timed JSON.")));
}

function SettingsDialog({ api, host }) {
  const [open, setOpen] = React.useState(false);
  const [container, setContainer] = React.useState(null);
  const [, rerender] = React.useReducer(n => n + 1, 0);
  const previousFocus = React.useRef(null);
  const [toolbarPrefs, setToolbarPrefs] = React.useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("kefe.toolbar.preferences") || "{}");
      return { allowDrag: saved.allowDrag !== false, showLabels: saved.showLabels !== false };
    } catch (_) { return { allowDrag: true, showLabels: true }; }
  });
  const updateToolbarPref = (key, value) => {
    setToolbarPrefs(current => {
      const next = { ...current, [key]: value };
      try { localStorage.setItem("kefe.toolbar.preferences", JSON.stringify(next)); } catch (_) {}
      window.kefeToolbarPreferences = next;
      window.dispatchEvent(new CustomEvent("kefe-toolbar-preferences-change", { detail: next }));
      return next;
    });
  };
  React.useEffect(() => {
    window.kefeToolbarPreferences = toolbarPrefs;
    window.dispatchEvent(new CustomEvent('kefe-toolbar-preferences-change', { detail: toolbarPrefs }));
  }, [toolbarPrefs]);
  const groups = api.schema().map((group, index) => {
    const title = group.title || group.group || group.label || `Group ${index + 1}`;
    return { id: group.id || slugify(title), title, items: group.items || [] };
  });
  React.useEffect(() => {
    // The legacy settings API has no unsubscribe; this app mounts only once.
    api.onChange?.(() => rerender());
    const onClick = event => {
      const target = event.target instanceof Element ? event.target.closest('[data-top-panel="settings"]') : null;
      if (!target) return;
      event.preventDefault();
      previousFocus.current = document.activeElement;
      host.hidden = false;
      setOpen(true);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [api, host]);
  React.useLayoutEffect(() => {
    host.hidden = !open;
    host.dataset.state = open ? "open" : "closed";
    document.documentElement.classList.toggle("shad-dialog-open", open);
    return () => document.documentElement.classList.remove("shad-dialog-open");
  }, [host, open]);
  return h(Dialog, { open, onOpenChange: setOpen }, h(DialogContent, {
    container: host, ref: setContainer,
    onCloseAutoFocus: event => {
      if (previousFocus.current?.isConnected) {
        event.preventDefault();
        previousFocus.current.focus({ preventScroll: true });
      }
    },
  },
    h("div", { className: "shad-dialog-header" },
      h("div", { className: "shad-dialog-header-text" },
        h(DialogTitle, null, "Settings"),
        h(DialogDescription, null, "Configure playback timing, visual engine limits, title card, and default export preferences.")),
      h(DialogClose, { className: "shad-icon-btn shad-dialog-close", "aria-label": "Close settings" }, icon("close"))),
    h("div", { className: "shad-dialog-body" },
      h(Accordion, { type: "single", collapsible: true, defaultValue: groups.find(g => g.id === "lyrics")?.id || groups[0]?.id },
        groups.map(group => h(AccordionItem, { value: group.id, key: group.id },
          h(AccordionTrigger, { id: `kefe-settings-${group.id}-trigger`, "aria-controls": `kefe-settings-${group.id}-content` },
            h("span", { className: "shad-accordion-title-wrap" }, icon(GROUP_ICONS[group.id] || "sliders", "shad-accordion-icon"), group.title)),
          h(AccordionContent, { id: `kefe-settings-${group.id}-content`, "aria-labelledby": `kefe-settings-${group.id}-trigger` },
            group.items.map(item => h(SettingsRow, { key: item.key, item, api, container })))))),
      h(LyricsSettings, { container }),
      h("section", { className: "shad-toolbar-settings", "aria-labelledby": "shad-toolbar-settings-title" },
        h("div", { className: "shad-toolbar-settings-heading" },
          h("div", null,
            h("h3", { id: "shad-toolbar-settings-title" }, "Toolbar"),
            h("p", null, "The toolbar docks to the lower edge of the preview. Use these controls to customise how it behaves."))),
        h("div", { className: "shad-toolbar-help" },
          h("p", null, h("strong", null, "Move it: "), "Drag the dotted grip at the left of the toolbar. On touchscreens, press and drag the grip."),
          h("p", null, h("strong", null, "Dock it again: "), "Double-click the grip, or focus it and press Home."),
          h("p", null, h("strong", null, "Fine positioning: "), "Focus the grip and use the arrow keys. Hold Shift to move in larger steps."),
          h("p", null, h("strong", null, "If it will not move: "), "Turn on Allow toolbar dragging here and unlock Toolbar position from the toolbar's More actions menu.")),
        h("div", { className: "shad-toolbar-pref-row" },
          h("div", null, h("div", { className: "shad-setting-label" }, "Allow toolbar dragging"), h("div", { className: "shad-setting-hint" }, "Turn off to keep the toolbar fixed below the preview.")),
          h(Switch, { checked: toolbarPrefs.allowDrag, "aria-label": "Allow toolbar dragging", onCheckedChange: value => updateToolbarPref("allowDrag", value) })),
        h("div", { className: "shad-toolbar-pref-row" },
          h("div", null, h("div", { className: "shad-setting-label" }, "Show toolbar labels"), h("div", { className: "shad-setting-hint" }, "Show or hide the small group and control labels.")),
          h(Switch, { checked: toolbarPrefs.showLabels, "aria-label": "Show toolbar labels", onCheckedChange: value => updateToolbarPref("showLabels", value) })),
        h(Button, { type: "button", variant: "outline", className: "shad-toolbar-reset", onClick: () => window.dispatchEvent(new Event("kefe-toolbar-redock")) }, "Reset toolbar position")),
      h("div", { className: "shad-settings-actions", style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", paddingTop: "12px" } },
        h("a", { className: "shad-btn shad-btn--ghost", href: "https://github.com/Tezzaaaaaa/Kefe", target: "_blank", rel: "noopener noreferrer", "aria-label": "KEFE on GitHub" },
          icon("github", "shad-settings-github-icon"), "GitHub"),
        h(Button, { type: "button", variant: "outline", onClick: () => api.reset() }, "Reset all settings")))));
}

function mountSettingsDialog() {
  const api = window.kefeSettings;
  if (!api || typeof api.schema !== "function" || document.querySelector(".shad-settings-root")) return;
  const host = document.createElement("div");
  host.className = "shad-settings-root shad-dialog-root";
  host.hidden = true;
  document.body.append(host);
  createRoot(host).render(h(SettingsDialog, { api, host }));
}
if (typeof window !== "undefined") {
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mountSettingsDialog, { once: true });
  else mountSettingsDialog();
}
