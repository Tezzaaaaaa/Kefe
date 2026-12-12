/* Central KEFE settings: site defaults plus the major controls for each editor feature. */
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
const GROUP_ICONS = {
  playback: "play", lyrics: "list-music", appearance: "type", background: "image",
  visualisers: "audio-waveform", export: "download", interface: "sliders"
};
const slugify = value => String(value || "group").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const hIcon = (name, className) => h("span", {
  className, "aria-hidden": true,
  dangerouslySetInnerHTML: { __html: renderKefeIcon(name, "", 15, 1.9) }
});
function formatValue(item, value) {
  if (typeof item.fmt === "function") return item.fmt(Number(value));
  if (item.key === "fftPower") return String(Math.pow(2, Number(value) || 11));
  return String(value) + (item.unit || "");
}
function normalizeOptions(options) {
  return (options || []).map(opt => Array.isArray(opt)
    ? { value: String(opt[0]), label: String(opt[1] ?? opt[0]), disabled: false }
    : opt && typeof opt === "object"
      ? { value: String(opt.value), label: String(opt.label ?? opt.value), disabled: !!opt.disabled }
      : { value: String(opt), label: String(opt), disabled: false });
}
function SettingCopy({ label, hint }) {
  return h("div", { className: "shad-setting-copy" },
    h("div", { className: "shad-setting-label" }, label),
    hint && h("div", { className: "shad-setting-hint" }, hint));
}
function Field({ label, hint, children }) {
  return h("div", { className: "shad-setting-row shad-setting-row--custom" },
    h(SettingCopy, { label, hint }), children);
}
function SettingsRow({ item, api, container }) {
  const value = api.get(item.key);
  let control;
  if (item.type === "range") {
    control = h("div", { className: "shad-setting-control-stack" },
      h("output", { className: "shad-setting-value" }, formatValue(item, value)),
      h(Slider, { min: item.min, max: item.max, step: item.step, value: Number(value), label: item.label,
        onValueChange: ([next]) => api.set(item.key, next) }));
  } else if (item.type === "toggle" || item.type === "boolean") {
    control = h(Switch, { checked: Boolean(value), "aria-label": item.label, onCheckedChange: next => api.set(item.key, next) });
  } else if (item.type === "select") {
    control = h(Select, { value: String(value ?? ""), onValueChange: next => api.set(item.key, next) },
      h(SelectTrigger, { "aria-label": item.label }, h(SelectValue)),
      h(SelectContent, { container }, normalizeOptions(item.options).map(option =>
        h(SelectItem, { key: option.value, value: option.value, disabled: option.disabled }, option.label))));
  }
  return h("div", { className: "shad-setting-row shad-setting-row--" + item.type }, h(SettingCopy, { label: item.label, hint: item.hint }), control);
}

const LYRIC_DEFAULTS = { mode: "line", chunk: 3, caseMode: "asis", alignment: "justify" };
function LyricsSettings() {
  const [value, setValue] = React.useState(() => window.kefeLyricStudio?.settings?.() || LYRIC_DEFAULTS);
  const [lyricsEnabled, setLyricsEnabled] = React.useState(() => document.getElementById("lyricsEnabledToggle")?.getAttribute("aria-checked") !== "false");
  React.useEffect(() => {
    const native = document.getElementById("lyricsEnabledToggle");
    if (!native) return;
    const sync = () => setLyricsEnabled(native.getAttribute("aria-checked") !== "false");
    native.addEventListener("click", sync);
    const observer = typeof MutationObserver !== "undefined" ? new MutationObserver(sync) : null;
    observer?.observe(native, { attributes: true, attributeFilter: ["aria-checked"] });
    return () => { native.removeEventListener("click", sync); observer?.disconnect(); };
  }, []);
  const updateLyricsEnabled = next => {
    const native = document.getElementById("lyricsEnabledToggle");
    if (native && (native.getAttribute("aria-checked") !== "false") !== next) native.click();
    setLyricsEnabled(next);
  };
  React.useEffect(() => {
    const sync = () => setValue(window.kefeLyricStudio?.settings?.() || LYRIC_DEFAULTS);
    window.addEventListener("kefe-lyric-studio-changed", sync);
    return () => window.removeEventListener("kefe-lyric-studio-changed", sync);
  }, []);
  const update = patch => {
    const next = { ...value, ...patch };
    setValue(next);
    window.kefeLyricStudio?.applySettings?.(next);
  };
  const select = (label, current, options, key) => h(Field, { label },
    h(Select, { value: current, onValueChange: next => update({ [key]: next }) },
      h(SelectTrigger, { "aria-label": label }, h(SelectValue)),
      h(SelectContent, null, options.map(option => h(SelectItem, { key: option[0], value: option[0] }, option[1])))));
  return h(React.Fragment, null,
    h(Field, { label: "Show lyrics", hint: "Include lyric text in the preview and exported video." },
      h(Switch, { checked: lyricsEnabled, "aria-label": "Show lyrics", onCheckedChange: updateLyricsEnabled })),
    select("Lyric display", value.mode, [["line","Line"],["word","Word"],["chunk","Chunk"]], "mode"),
    value.mode === "chunk" && h(Field, { label: "Words per chunk" },
      h("div", { className: "shad-setting-control-stack" },
        h("output", { className: "shad-setting-value" }, String(value.chunk)),
        h(Slider, { min: 2, max: 8, step: 1, value: value.chunk, label: "Words per chunk", onValueChange: ([next]) => update({ chunk: next }) }))),
    select("Text case", value.caseMode, [["asis","As written"],["upper","UPPERCASE"],["lower","lowercase"],["title","Title Case"],["sentence","Sentence case"]], "caseMode"),
    select("Fetched lyrics alignment", value.alignment, [["left","Left"],["center","Centre"],["right","Right"],["justify","Justify"]], "alignment"));
}

const STYLE_DEFAULTS = {
  textColor: "", accentColor: "", inactiveColor: "", scale: 100, offsetX: 0, offsetY: 0,
  outline: { on: false, color: "#000000", width: 4 },
  glow: { on: false, color: "#ffffff", blur: 24, strength: 70 }
};
function AppearanceSettings() {
  const effects = (Array.isArray(window.KEFE_EFFECTS) ? window.KEFE_EFFECTS : [{ key: "apple", label: "Apple Lyrics" }])
    .map(effect => ({ value: String(effect.key), label: String(effect.label || effect.key) }));
  const activeEffectFromEditor = () => document.querySelector("#lyricEffectOptions .kefe-lyric-effect-option.active")?.dataset.effect || "apple";
  const [activeEffect, setActiveEffect] = React.useState(activeEffectFromEditor);
  const [effect, setEffect] = React.useState(activeEffectFromEditor);
  const [style, setStyle] = React.useState(() => window.kefeStyle?.state?.(effect) || STYLE_DEFAULTS);
  const [font, setFont] = React.useState(() => document.getElementById("fontOverride")?.value || "");
  React.useEffect(() => {
    const onEffect = event => {
      const id = event.detail?.effect;
      if (id) { setActiveEffect(String(id)); setEffect(String(id)); }
    };
    const onStyle = event => {
      if (event.detail?.effect === effect && event.detail?.style) setStyle(event.detail.style);
    };
    const fontSelect = document.getElementById("fontOverride");
    const onFont = () => setFont(fontSelect?.value || "");
    window.addEventListener("kefe-effect-change", onEffect);
    window.addEventListener("kefe-style-settings-change", onStyle);
    fontSelect?.addEventListener("change", onFont);
    return () => {
      window.removeEventListener("kefe-effect-change", onEffect);
      window.removeEventListener("kefe-style-settings-change", onStyle);
      fontSelect?.removeEventListener("change", onFont);
    };
  }, [effect]);
  React.useEffect(() => {
    setStyle(window.kefeStyle?.state?.(effect) || STYLE_DEFAULTS);
  }, [effect]);
  const apply = next => {
    setStyle(next);
    window.kefeStyle?.applyState?.(next, effect);
    window.dispatchEvent(new CustomEvent("kefe-style-settings-change", { detail: { effect, style: next } }));
  };
  const update = (key, nextValue) => apply({ ...style, [key]: nextValue });
  const updateNested = (group, key, nextValue) => apply({ ...style, [group]: { ...style[group], [key]: nextValue } });
  const colorField = (label, key, current, allowAuto) => h(Field, { label },
    h("div", { className: "shad-setting-inline-control" },
      h("input", { type: "color", className: "shad-setting-color", "aria-label": label, value: current || "#ffffff", onChange: event => update(key, event.target.value) }),
      allowAuto && h(Button, { type: "button", variant: "outline", size: "sm", onClick: () => update(key, "") }, "Auto")));
  const rangeField = (label, key, min, max, step, suffix) => h(Field, { label },
    h("div", { className: "shad-setting-control-stack" },
      h("output", { className: "shad-setting-value" }, String(style[key]) + suffix),
      h(Slider, { min, max, step, value: Number(style[key]), label, onValueChange: ([next]) => update(key, next) })));
  const toggleField = (label, group) => h(Field, { label },
    h(Switch, { checked: !!style[group].on, "aria-label": label, onCheckedChange: next => updateNested(group, "on", next) }));
  const fontSelect = document.getElementById("fontOverride");
  const fontOptions = fontSelect ? Array.from(fontSelect.options).map(option => ({ value: option.value || "__effect_default__", label: option.textContent })) : [{ value: "__effect_default__", label: "Effect default" }];
  return h(React.Fragment, null,
    h(Field, { label: "Effect style" },
      h(Select, { value: effects.some(item => item.value === effect) ? effect : (effects[0]?.value || "apple"), onValueChange: next => setEffect(next) },
        h(SelectTrigger, { "aria-label": "Effect style" }, h(SelectValue)),
        h(SelectContent, null, effects.map(item => h(SelectItem, { key: item.value, value: item.value }, item.label))))),
    effect === activeEffect
      ? h(Field, { label: "Font" },
          h(Select, { value: fontOptions.find(item => item.value === (font || "__effect_default__"))?.value || "__effect_default__", onValueChange: next => {
            const native = document.getElementById("fontOverride");
            const actual = next === "__effect_default__" ? "" : next;
            if (native) { native.value = actual; native.dispatchEvent(new Event("change", { bubbles: true })); }
            setFont(actual);
          }},
            h(SelectTrigger, { "aria-label": "Lyric font" }, h(SelectValue)),
            h(SelectContent, null, fontOptions.map(item => h(SelectItem, { key: item.value || "default", value: item.value }, item.label)))))
      : h(Field, { label: "Font", hint: "Select this lyric effect in the editor to change its font." },
          h("span", { className: "shad-setting-hint" }, "Font controls apply to the currently selected lyric effect.")),
    colorField("Text colour", "textColor", style.textColor, true),
    colorField("Accent colour", "accentColor", style.accentColor, true),
    colorField("Inactive word colour", "inactiveColor", style.inactiveColor, true),
    rangeField("Text size", "scale", 50, 160, 1, "%"),
    rangeField("Horizontal placement", "offsetX", -2, 2, 1, "%"),
    rangeField("Vertical placement", "offsetY", -7, 7, 1, "%"),
    h(Field, { label: "Outline" },
      h("div", { className: "shad-setting-control-stack" },
        h(Switch, { checked: !!style.outline.on, "aria-label": "Outline", onCheckedChange: next => updateNested("outline", "on", next) }),
        style.outline.on && h(React.Fragment, null,
          h("input", { type: "color", className: "shad-setting-color", "aria-label": "Outline colour", value: style.outline.color, onChange: event => updateNested("outline", "color", event.target.value) }),
          h(Slider, { min: 1, max: 16, step: 1, value: style.outline.width, label: "Outline width", onValueChange: ([next]) => updateNested("outline", "width", next) })))),
    h(Field, { label: "Glow" },
      h("div", { className: "shad-setting-control-stack" },
        h(Switch, { checked: !!style.glow.on, "aria-label": "Glow", onCheckedChange: next => updateNested("glow", "on", next) }),
        style.glow.on && h(React.Fragment, null,
          h("input", { type: "color", className: "shad-setting-color", "aria-label": "Glow colour", value: style.glow.color, onChange: event => updateNested("glow", "color", event.target.value) }),
          h(Slider, { min: 2, max: 80, step: 1, value: style.glow.blur, label: "Glow size", onValueChange: ([next]) => updateNested("glow", "blur", next) }),
          h(Slider, { min: 10, max: 100, step: 1, value: style.glow.strength, label: "Glow strength", onValueChange: ([next]) => updateNested("glow", "strength", next) })))));
}

function BackgroundSettings() {
  const [mode, setMode] = React.useState(() => document.getElementById("visualiserBackground")?.value || "off");
  const [darkness, setDarkness] = React.useState(() => Number(document.getElementById("backgroundTransparency")?.value || 0));
  const [videoAvailable, setVideoAvailable] = React.useState(() => {
    const option = document.querySelector('#visualiserBackground option[value="video"]');
    return !!option && !option.disabled;
  });
  React.useEffect(() => {
    const select = document.getElementById("visualiserBackground");
    const range = document.getElementById("backgroundTransparency");
    const syncMode = () => setMode(select?.value || "off");
    const syncDarkness = () => setDarkness(Number(range?.value || 0));
    const syncVideo = () => setVideoAvailable(!!select?.querySelector('option[value="video"]:not(:disabled)'));
    select?.addEventListener("change", syncMode);
    range?.addEventListener("input", syncDarkness);
    const observer = select && typeof MutationObserver !== "undefined" ? new MutationObserver(syncVideo) : null;
    observer?.observe(select, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled"] });
    return () => {
      select?.removeEventListener("change", syncMode);
      range?.removeEventListener("input", syncDarkness);
      observer?.disconnect();
    };
  }, []);
  const updateMode = next => {
    const select = document.getElementById("visualiserBackground");
    if (!select) return;
    if (next === "video" && select.querySelector('option[value="video"]')?.disabled) return;
    select.value = next;
    select.dispatchEvent(new Event("change", { bubbles: true }));
    setMode(next);
  };
  const updateDarkness = next => {
    const range = document.getElementById("backgroundTransparency");
    if (!range) return;
    range.value = String(next);
    range.dispatchEvent(new Event("input", { bubbles: true }));
    setDarkness(next);
  };
  return h(React.Fragment, null,
    h(Field, { label: "Background source" },
      h(Select, { value: mode, onValueChange: updateMode },
        h(SelectTrigger, { "aria-label": "Background source" }, h(SelectValue)),
        h(SelectContent, null,
          h(SelectItem, { value: "off" }, "Off"),
          h(SelectItem, { value: "apple" }, "Apple Motion Art"),
          h(SelectItem, { value: "gradient" }, "Album Palette Gradient"),
          h(SelectItem, { value: "video", disabled: !videoAvailable }, "Uploaded video")))),
    h(Field, { label: "Background darkness", hint: "Darkens the background to improve lyric contrast." },
      h("div", { className: "shad-setting-control-stack" },
        h("output", { className: "shad-setting-value" }, String(darkness) + "%"),
        h(Slider, { min: 0, max: 100, step: 1, value: darkness, label: "Background darkness", onValueChange: ([next]) => updateDarkness(next) }))));
}

function InterfaceSettings() {
  const [safeInset, setSafeInset] = React.useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("kefe.toolbar.preferences.v1") || "{}");
      return Number.isFinite(saved.safeInset) ? Math.max(2, Math.min(20, saved.safeInset)) : 5;
    } catch (_) { return 5; }
  });
  const [toolbarPrefs, setToolbarPrefs] = React.useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("kefe.toolbar.preferences") || "{}");
      return { allowDrag: saved.allowDrag !== false, showLabels: saved.showLabels !== false };
    } catch (_) { return { allowDrag: true, showLabels: true }; }
  });
  const updateSafeInset = value => {
    const next = Math.max(2, Math.min(20, Number(value) || 5));
    setSafeInset(next);
    try {
      const saved = JSON.parse(localStorage.getItem("kefe.toolbar.preferences.v1") || "{}");
      localStorage.setItem("kefe.toolbar.preferences.v1", JSON.stringify({ ...saved, safeInset: next }));
    } catch (_) {}
    window.dispatchEvent(new CustomEvent("kefe-toolbar-change", { detail: { action: "safe-inset", value: next } }));
  };
  React.useEffect(() => {
    const sync = event => {
      if (event.detail?.action === "safe-inset" && Number.isFinite(Number(event.detail.value))) {
        setSafeInset(Math.max(2, Math.min(20, Number(event.detail.value))));
      }
    };
    window.addEventListener("kefe-toolbar-change", sync);
    return () => window.removeEventListener("kefe-toolbar-change", sync);
  }, []);
  const update = (key, value) => {
    setToolbarPrefs(current => {
      const next = { ...current, [key]: value };
      try { localStorage.setItem("kefe.toolbar.preferences", JSON.stringify(next)); } catch (_) {}
      window.kefeToolbarPreferences = next;
      window.dispatchEvent(new CustomEvent("kefe-toolbar-preferences-change", { detail: next }));
      return next;
    });
  };
  React.useEffect(() => {
    const sync = event => {
      const next = event.detail;
      if (!next || typeof next !== "object") return;
      setToolbarPrefs(current =>
        current.allowDrag === (next.allowDrag !== false) && current.showLabels === (next.showLabels !== false)
          ? current
          : { allowDrag: next.allowDrag !== false, showLabels: next.showLabels !== false });
    };
    window.addEventListener("kefe-toolbar-preferences-change", sync);
    window.kefeToolbarPreferences = toolbarPrefs;
    window.dispatchEvent(new CustomEvent("kefe-toolbar-preferences-change", { detail: toolbarPrefs }));
    return () => window.removeEventListener("kefe-toolbar-preferences-change", sync);
  }, [toolbarPrefs]);
  return h(React.Fragment, null,
    h(Field, { label: "Preview safe-area inset", hint: "Keep lyric text away from the edges of the video." },
      h("div", { className: "shad-setting-control-stack" },
        h("output", { className: "shad-setting-value" }, String(safeInset) + "%"),
        h(Slider, { min: 2, max: 20, step: 1, value: safeInset, label: "Safe-area inset", onValueChange: ([next]) => updateSafeInset(next) }))),
    h(Field, { label: "Allow toolbar dragging", hint: "Turn off to keep the preview toolbar fixed in place." },
      h(Switch, { checked: toolbarPrefs.allowDrag, "aria-label": "Allow toolbar dragging", onCheckedChange: value => update("allowDrag", value) })),
    h(Field, { label: "Show toolbar labels", hint: "Show or hide the small labels on toolbar controls." },
      h(Switch, { checked: toolbarPrefs.showLabels, "aria-label": "Show toolbar labels", onCheckedChange: value => update("showLabels", value) })),
    h(Button, { type: "button", variant: "outline", className: "shad-toolbar-reset", onClick: () => window.dispatchEvent(new Event("kefe-toolbar-redock")) }, "Reset toolbar position"));
}

function SettingsDialog({ api, host }) {
  const [open, setOpen] = React.useState(false);
  const [container, setContainer] = React.useState(null);
  const [, rerender] = React.useReducer(n => n + 1, 0);
  const previousFocus = React.useRef(null);
  const apiGroups = api.schema().map((group, index) => {
    const title = group.title || group.group || group.label || "Group " + (index + 1);
    return { id: group.id || slugify(title), title, items: group.items || [] };
  });
  const groups = [
    { id: "playback", title: "Playback", items: apiGroups.find(group => group.id === "playback")?.items || [] },
    { id: "lyrics", title: "Lyrics", render: () => h(LyricsSettings) },
    { id: "appearance", title: "Lyric appearance", render: () => h(AppearanceSettings) },
    { id: "background", title: "Background", render: () => h(BackgroundSettings) },
    { id: "visualisers", title: "Visualisers", items: apiGroups.find(group => group.id === "visualisers")?.items || [] },
    { id: "export", title: "Export", items: apiGroups.find(group => group.id === "export")?.items || [] },
    { id: "interface", title: "Interface & toolbar", render: () => h(InterfaceSettings) }
  ];
  const resetAll = () => {
    api.reset();
    window.kefeLyricStudio?.applySettings?.(LYRIC_DEFAULTS);
    const lyricsToggle = document.getElementById("lyricsEnabledToggle");
    if (lyricsToggle && lyricsToggle.getAttribute("aria-checked") === "false") lyricsToggle.click();
    const styleApi = window.kefeStyle;
    if (styleApi?.applyState) {
      const ids = (Array.isArray(window.KEFE_EFFECTS) ? window.KEFE_EFFECTS.map(effect => effect.key) : ["apple"]);
      ids.forEach(id => {
        const next = styleApi.applyState(STYLE_DEFAULTS, id);
        window.dispatchEvent(new CustomEvent("kefe-style-settings-change", { detail: { effect: id, style: next } }));
      });
    }
    try { localStorage.removeItem("kefe.effect-fonts.v1"); } catch (_) {}
    const font = document.getElementById("fontOverride");
    if (font) { font.value = ""; font.dispatchEvent(new Event("change", { bubbles: true })); }
    const background = document.getElementById("visualiserBackground");
    if (background) { background.value = "off"; background.dispatchEvent(new Event("change", { bubbles: true })); }
    const darkness = document.getElementById("backgroundTransparency");
    if (darkness) { darkness.value = "0"; darkness.dispatchEvent(new Event("input", { bubbles: true })); }
    try {
      localStorage.setItem("kefe.toolbar.preferences", JSON.stringify({ allowDrag: true, showLabels: true }));
    } catch (_) {}
    window.kefeToolbarPreferences = { allowDrag: true, showLabels: true };
    window.dispatchEvent(new CustomEvent("kefe-toolbar-preferences-change", { detail: window.kefeToolbarPreferences }));
    try {
      const saved = JSON.parse(localStorage.getItem("kefe.toolbar.preferences.v1") || "{}");
      localStorage.setItem("kefe.toolbar.preferences.v1", JSON.stringify({ ...saved, safeInset: 5 }));
    } catch (_) {}
    window.dispatchEvent(new CustomEvent("kefe-toolbar-change", { detail: { action: "safe-inset", value: 5 } }));
    window.dispatchEvent(new Event("kefe-toolbar-redock"));
    rerender();
  };
  React.useEffect(() => {
    api.onChange?.(() => rerender());
    const onClick = event => {
      const target = event.target instanceof Element ? event.target.closest('[data-top-panel="settings"]') : null;
      if (!target) return;
      event.preventDefault();
      previousFocus.current = document.activeElement;
      host.hidden = false;
      setOpen(true);
    };
    const closeForAccount = () => setOpen(false);
    document.addEventListener("click", onClick);
    window.addEventListener("kefe-account-open", closeForAccount);
    return () => {
      document.removeEventListener("click", onClick);
      window.removeEventListener("kefe-account-open", closeForAccount);
    };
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
    }
  },
    h("div", { className: "shad-dialog-header" },
      h("div", { className: "shad-dialog-header-text" },
        h(DialogTitle, null, "Settings"),
        h(DialogDescription, null, "Configure the important defaults and behaviour for each part of KEFE.")),
      h(DialogClose, { className: "shad-icon-btn shad-dialog-close", "aria-label": "Close settings" }, hIcon("close"))),
    h("div", { className: "shad-dialog-body" },
      h(Accordion, { type: "single", collapsible: true, defaultValue: "lyrics" },
        groups.map(group => h(AccordionItem, { value: group.id, key: group.id },
          h(AccordionTrigger, { id: "kefe-settings-" + group.id + "-trigger", "aria-controls": "kefe-settings-" + group.id + "-content" },
            h("span", { className: "shad-accordion-title-wrap" }, hIcon(GROUP_ICONS[group.id] || "sliders", "shad-accordion-icon"), group.title)),
          h(AccordionContent, { id: "kefe-settings-" + group.id + "-content", "aria-labelledby": "kefe-settings-" + group.id + "-trigger" },
            group.render ? group.render() : group.items.map(item => h(SettingsRow, { key: item.key, item, api, container })))))),
      h("section", { className: "shad-settings-account", "aria-label": "Optional local account" },
        h("div", { className: "shad-settings-account-copy" },
          h("div", { className: "shad-settings-account-title" }, "Optional local account"),
          h("div", { className: "shad-settings-account-description" }, "Create a device-local profile. KEFE works without signing in; this does not enable cloud sync.")),
        h(Button, { type: "button", variant: "outline", "data-kefe-account-open": "true" }, "Sign in")),
      h("div", { className: "shad-settings-actions", style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", paddingTop: "12px" } },
        h("a", { className: "shad-btn shad-btn--ghost", href: "https://github.com/Tezzaaaaaa/Kefe", target: "_blank", rel: "noopener noreferrer", "aria-label": "KEFE on GitHub" },
          hIcon("github", "shad-settings-github-icon"), "GitHub"),
        h(Button, { type: "button", variant: "outline", onClick: resetAll }, "Reset all settings")))));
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
