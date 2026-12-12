/* Optional, local-only KEFE accounts. No network requests are made: account
   records and salted password verifiers stay in this browser's localStorage. */
import * as React from "react";
import { createRoot } from "react-dom/client";
import { createPortal } from "react-dom";
import { Avatar, AvatarFallback } from "../components/ui/avatar.js";
import { Button } from "../components/ui/button.js";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../components/ui/dialog.js";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "../components/ui/dropdown-menu.js";
import { Input } from "../components/ui/input.js";
import { Label } from "../components/ui/label.js";
import { SidebarMenuButton } from "../components/ui/sidebar.js";
import { renderKefeIcon } from "../app/ui/icons.js";

const h = React.createElement;
const ACCOUNT_KEY = "kefe.accounts.local.v1";
const SESSION_KEY = "kefe.session.v1";
const ITERATIONS = 210000;
const icon = (name, cls = "") => h("span", { className: cls, "aria-hidden": true, dangerouslySetInnerHTML: { __html: renderKefeIcon(name, "", 16, 1.9) } });
function readAccounts() {
  try {
    const value = JSON.parse(localStorage.getItem(ACCOUNT_KEY) || "[]");
    return Array.isArray(value) ? value.filter(item => item && typeof item.id === "string" && typeof item.email === "string") : [];
  } catch (_) { return []; }
}
function getSession() {
  try {
    const session = JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
    return readAccounts().find(account => account.id === session?.accountId) || null;
  } catch (_) { return null; }
}
function emitSessionChange() { window.dispatchEvent(new CustomEvent("kefe-local-account-change", { detail: { account: getSession() } })); }
function encode(bytes) { return btoa(String.fromCharCode(...new Uint8Array(bytes))); }
function decode(value) { return Uint8Array.from(atob(value), char => char.charCodeAt(0)); }
async function verifier(password, salt) {
  if (!globalThis.crypto?.subtle) throw new Error("Secure password storage is not available in this browser. Open KEFE over HTTPS or localhost.");
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  return encode(await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: ITERATIONS, hash: "SHA-256" }, material, 256));
}
function initials(name) {
  return String(name || "K").trim().split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map(part => part[0]).join("").toUpperCase() || "K";
}
function AuthSurface({ userHost }) {
  const [account, setAccount] = React.useState(getSession);
  const [open, setOpen] = React.useState(false);
  const [mode, setMode] = React.useState("signin");
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => {
    const sync = event => setAccount(event.detail?.account ?? getSession());
    const storage = event => { if (!event.key || event.key === ACCOUNT_KEY || event.key === SESSION_KEY) setAccount(getSession()); };
    const launch = event => { setMode(event.detail?.mode || "signin"); setName(""); setEmail(""); setPassword(""); setError(""); setOpen(true); };
    const removeAccount = () => {
      const current = getSession();
      if (!current || !window.confirm("Delete the local KEFE account and sign out on this device? This cannot be undone.")) return;
      localStorage.setItem(ACCOUNT_KEY, JSON.stringify(readAccounts().filter(item => item.id !== current.id)));
      localStorage.removeItem(SESSION_KEY);
      setOpen(false);
      emitSessionChange();
    };
    window.addEventListener("kefe-local-account-change", sync);
    window.addEventListener("storage", storage);
    window.addEventListener("kefe-account-open", launch);
    window.addEventListener("kefe-account-delete", removeAccount);
    document.addEventListener("click", onAccountOpen);
    return () => {
      window.removeEventListener("kefe-local-account-change", sync);
      window.removeEventListener("storage", storage);
      window.removeEventListener("kefe-account-open", launch);
      window.removeEventListener("kefe-account-delete", removeAccount);
      document.removeEventListener("click", onAccountOpen);
    };
    function onAccountOpen(event) {
      if (!event.target.closest?.("[data-kefe-account-open]")) return;
      event.preventDefault();
      window.dispatchEvent(new CustomEvent("kefe-account-open", { detail: { mode: "signin" } }));
    }
  }, []);
  const launch = nextMode => {
    setMode(nextMode);
    setError("");
    setName(""); setEmail(""); setPassword("");
    setOpen(true);
  };
  const authenticate = async event => {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError("");
    const normalizedEmail = email.trim().toLowerCase();
    try {
      const accounts = readAccounts();
      if (mode === "create") {
        const trimmedName = name.trim();
        if (trimmedName.length < 2 || trimmedName.length > 60) throw new Error("Enter a name between 2 and 60 characters.");
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) throw new Error("Enter a valid email address.");
        if (password.length < 8 || password.length > 256) throw new Error("Use a password between 8 and 256 characters.");
        if (accounts.some(item => item.email === normalizedEmail)) throw new Error("An account for this email already exists on this device. Sign in instead.");
        const salt = crypto.getRandomValues(new Uint8Array(16));
        const created = { id: crypto.randomUUID(), name: trimmedName, email: normalizedEmail, salt: encode(salt), passwordHash: await verifier(password, salt), createdAt: new Date().toISOString() };
        localStorage.setItem(ACCOUNT_KEY, JSON.stringify([...accounts, created]));
        localStorage.setItem(SESSION_KEY, JSON.stringify({ accountId: created.id, signedInAt: new Date().toISOString() }));
      } else {
        const found = accounts.find(item => item.email === normalizedEmail);
        if (!found || await verifier(password, decode(found.salt)) !== found.passwordHash) throw new Error("Email or password is incorrect.");
        localStorage.setItem(SESSION_KEY, JSON.stringify({ accountId: found.id, signedInAt: new Date().toISOString() }));
      }
      setAccount(getSession());
      emitSessionChange();
      setPassword("");
      setOpen(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save this account on the device.");
    } finally { setBusy(false); }
  };
  const signOut = () => { localStorage.removeItem(SESSION_KEY); setAccount(null); emitSessionChange(); };
  const userMenu = userHost ? createPortal(
    h(DropdownMenu, null,
      h(DropdownMenuTrigger, { asChild: true }, h(SidebarMenuButton, { className: "kefe-account-trigger", type: "button", "aria-label": account ? `Account menu for ${account.name}` : "Open local account" },
        h(Avatar, null, h(AvatarFallback, null, initials(account?.name))),
        h("span", { className: "kefe-account-copy" }, h("span", { className: "kefe-account-name" }, account?.name || "Local account"), h("span", { className: "kefe-account-status" }, account ? "Signed in on this device" : "Optional · stored locally")),
        icon("chevron-down", "kefe-account-chevron"))),
      h(DropdownMenuContent, { align: "start", side: "right" },
        h(DropdownMenuLabel, null, account ? account.email : "KEFE account"),
        h(DropdownMenuSeparator),
        account
          ? h(React.Fragment, null,
              h(DropdownMenuItem, { onSelect: signOut }, icon("log-out"), "Sign out"),
              h(DropdownMenuItem, { "data-variant": "destructive", onSelect: () => window.dispatchEvent(new Event("kefe-account-delete")) }, icon("trash"), "Delete local account"))
          : h(DropdownMenuItem, { onSelect: () => launch("signin") }, icon("user"), "Sign in or create account"))),
    userHost) : null;
  return h(React.Fragment, null,
    userMenu,
    h(Dialog, { open, onOpenChange: next => { setOpen(next); if (!next) setError(""); } },
      h(DialogContent, { className: "shad-dialog-content shad-auth-content", onOpenAutoFocus: event => { event.preventDefault(); document.getElementById(mode === "create" ? "kefeAccountName" : "kefeAccountEmail")?.focus(); } },
        h("div", { className: "shad-dialog-header" },
          h("div", { className: "shad-dialog-header-text" },
            h(DialogTitle, null, mode === "create" ? "Create a local account" : "Sign in to KEFE"),
            h(DialogDescription, null, "Your account stays on this device. It is not connected to a KEFE server.")),
          h("button", { className: "shad-icon-btn shad-dialog-close", type: "button", "aria-label": "Close account dialog", onClick: () => setOpen(false) }, icon("close"))),
        h("form", { className: "shad-auth-form", onSubmit: authenticate },
          mode === "create" && h("div", { className: "shad-auth-field" }, h(Label, { htmlFor: "kefeAccountName" }, "Your name"), h(Input, { id: "kefeAccountName", type: "text", autoComplete: "name", minLength: 2, maxLength: 60, required: true, value: name, onChange: event => setName(event.target.value), "data-kefe-no-autosave": "true" })),
          h("div", { className: "shad-auth-field" }, h(Label, { htmlFor: "kefeAccountEmail" }, "Email"), h(Input, { id: "kefeAccountEmail", type: "email", autoComplete: mode === "create" ? "email" : "username", maxLength: 254, required: true, value: email, onChange: event => setEmail(event.target.value), "data-kefe-no-autosave": "true" })),
          h("div", { className: "shad-auth-field" }, h(Label, { htmlFor: "kefeAccountPassword" }, "Password"), h(Input, { id: "kefeAccountPassword", type: "password", autoComplete: mode === "create" ? "new-password" : "current-password", minLength: mode === "create" ? 8 : undefined, maxLength: 256, required: true, value: password, onChange: event => setPassword(event.target.value), "data-kefe-no-autosave": "true" })),
          error && h("p", { className: "shad-auth-error", role: "alert" }, error),
          h("p", { className: "shad-auth-local-note" }, "This is a device-local convenience account, not cloud sync. Clearing this browser's site data removes it. Your editor works without signing in."),
          h("div", { className: "shad-auth-actions" },
            h(Button, { type: "submit", disabled: busy }, busy ? "Please wait…" : mode === "create" ? "Create account" : "Sign in"),
            h(Button, { type: "button", variant: "ghost", className: "shad-auth-toggle", onClick: () => { setMode(mode === "create" ? "signin" : "create"); setError(""); setPassword(""); } }, mode === "create" ? "Already have a local account? Sign in" : "New to KEFE? Create an account"))))));
}

function mountLocalLogin() {
  if (!document.querySelector("#kefeSidebarUser") || document.getElementById("kefeLocalAccountRoot")) return;
  const host = document.createElement("div");
  host.id = "kefeLocalAccountRoot";
  document.body.append(host);
  createRoot(host).render(h(AuthSurface, { userHost: document.getElementById("kefeSidebarUser") }));
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mountLocalLogin, { once: true });
else mountLocalLogin();
