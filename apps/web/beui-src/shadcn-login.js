/* KEFE cloud accounts — Supabase Auth + RLS-protected profiles. */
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
// Keep social sign-in hidden until provider credentials are configured in Supabase.
const SOCIAL_AUTH_ENABLED = false;
// Load Supabase lazily. A static CDN import sits in the module graph's import
// block, so when the offline regression suite aborts every https:// request
// the whole editor bundle fails to evaluate and every shadcn bridge dies with
// it. A dynamic import fails on its own and is caught here: the editor stays
// fully usable and the account surface simply has no cloud session.
let supabase = null;
const supabaseReady = import("https://esm.sh/@supabase/supabase-js@2.89.0")
  .then(({ createClient }) => {
    supabase = createClient("https://saiovzoyjfscetddrved.supabase.co", "sb_publishable_WAgNT4lbASyNh_LftTxqFA_43o_9O5e", {
      auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true, storageKey: "kefe.supabase.auth.v1" }
    });
  })
  .catch(() => { /* offline or blocked CDN — run without a cloud session. */ });
const icon = (name, cls = "") => h("span", { className: cls, "aria-hidden": true, dangerouslySetInnerHTML: { __html: renderKefeIcon(name, "", 16, 1.9) } });
const getProfile = user => ({ id: user.id, email: user.email || "", name: user.user_metadata?.display_name || user.user_metadata?.full_name || (user.email || "KEFE user").split("@")[0] });
const initials = name => String(name || "K").trim().split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map(part => part[0]).join("").toUpperCase() || "K";

function AuthSurface({ userHost }) {
  const [user, setUser] = React.useState(null);
  const [open, setOpen] = React.useState(false);
  const [mode, setMode] = React.useState("signin");
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState("");
  const [notice, setNotice] = React.useState("");
  const [busy, setBusy] = React.useState(true);

  React.useEffect(() => {
    let alive = true;
    let listener = null;
    supabaseReady.then(() => {
      if (!alive) return;
      if (!supabase) { setBusy(false); return; }
      supabase.auth.getSession().then(({ data, error: sessionError }) => {
        if (!alive) return;
        if (sessionError) setError(sessionError.message);
        setUser(data.session?.user || null);
        setBusy(false);
      });
      listener = supabase.auth.onAuthStateChange((_event, session) => {
        if (!alive) return;
        setUser(session?.user || null);
        window.dispatchEvent(new CustomEvent("kefe-account-change", { detail: { account: session?.user ? getProfile(session.user) : null } }));
      });
    });
    const launch = event => { setMode(event.detail?.mode || "signin"); setName(""); setEmail(""); setPassword(""); setError(""); setNotice(""); setOpen(true); };
    const onClick = event => {
      if (!event.target.closest?.("[data-kefe-account-open]")) return;
      event.preventDefault();
      launch({ detail: { mode: "signin" } });
    };
    window.addEventListener("kefe-account-open", launch);
    document.addEventListener("click", onClick);
    return () => { alive = false; listener?.subscription?.unsubscribe(); window.removeEventListener("kefe-account-open", launch); document.removeEventListener("click", onClick); };
  }, []);

  const launch = nextMode => { setMode(nextMode); setName(user ? getProfile(user).name : ""); setEmail(user?.email || ""); setPassword(""); setError(""); setNotice(""); setOpen(true); };
  const socialSignIn = async provider => {
    if (busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await supabaseReady;
      if (!supabase) throw new Error("Cloud accounts need a network connection. Your editor keeps working offline.");
      const { error: authError } = await supabase.auth.signInWithOAuth({ provider });
      if (authError) throw authError;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not start social sign-in.");
      setBusy(false);
    }
  };
  const submit = async event => {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await supabaseReady;
      if (!supabase) throw new Error("Cloud accounts need a network connection. Your editor keeps working offline.");
      if (mode === "create") {
        const displayName = name.trim();
        if (displayName.length < 2 || displayName.length > 60) throw new Error("Enter a name between 2 and 60 characters.");
        if (password.length < 8 || password.length > 256) throw new Error("Use a password between 8 and 256 characters.");
        const { data, error: authError } = await supabase.auth.signUp({ email: email.trim().toLowerCase(), password, options: { data: { display_name: displayName }, emailRedirectTo: window.location.origin + window.location.pathname } });
        if (authError) throw authError;
        if (!data.session) { setNotice("Check your email to confirm your KEFE account, then sign in."); setMode("signin"); setPassword(""); return; }
        setUser(data.user); setOpen(false);
      } else if (mode === "profile") {
        const displayName = name.trim();
        if (displayName.length < 2 || displayName.length > 60) throw new Error("Enter a name between 2 and 60 characters.");
        const { data, error: updateError } = await supabase.auth.updateUser({ data: { display_name: displayName } });
        if (updateError) throw updateError;
        setUser(data.user); setOpen(false);
      } else {
        const { data, error: authError } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
        if (authError) throw authError;
        setUser(data.user); setOpen(false);
      }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not complete that account action."); }
    finally { setBusy(false); }
  };
  const signOut = async () => {
    setBusy(true);
    await supabaseReady;
    if (!supabase) { setError("Cloud accounts need a network connection."); setBusy(false); return; }
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) setError(signOutError.message);
    else { setUser(null); setOpen(false); }
    setBusy(false);
  };
  const account = user ? getProfile(user) : null;
  const userMenu = userHost ? createPortal(
    h(DropdownMenu, null,
      h(DropdownMenuTrigger, { asChild: true }, h(SidebarMenuButton, { className: "kefe-account-trigger", type: "button", "aria-label": account ? `Account menu for ${account.name}` : "Open KEFE account" },
        h(Avatar, null, h(AvatarFallback, null, initials(account?.name))),
        h("span", { className: "kefe-account-copy" }, h("span", { className: "kefe-account-name" }, account?.name || "KEFE account"), h("span", { className: "kefe-account-status" }, account ? "Cloud account" : "Sign in")),
        icon("chevron-down", "kefe-account-chevron"))),
      h(DropdownMenuContent, { align: "start", side: "right" },
        h(DropdownMenuLabel, null, account ? account.email : "KEFE account"),
        h(DropdownMenuSeparator),
        account
          ? h(React.Fragment, null,
              h(DropdownMenuItem, { onSelect: () => launch("profile") }, icon("user"), "Edit profile"),
              h(DropdownMenuItem, { onSelect: signOut }, icon("log-out"), "Sign out"))
          : h(DropdownMenuItem, { onSelect: () => launch("signin") }, icon("user"), "Sign in or create account"))),
    userHost) : null;

  return h(React.Fragment, null, userMenu,
    h(Dialog, { open, onOpenChange: setOpen },
      h(DialogContent, { className: "shad-dialog-content shad-auth-content", onOpenAutoFocus: event => { event.preventDefault(); document.getElementById(mode === "create" || mode === "profile" ? "kefeAccountName" : "kefeAccountEmail")?.focus(); } },
        h("div", { className: "shad-dialog-header" },
          h("div", { className: "shad-dialog-header-text" },
            h(DialogTitle, null, mode === "create" ? "Create your KEFE account" : mode === "profile" ? "Your profile" : "Sign in to KEFE"),
            h(DialogDescription, null, "Your KEFE account profile is available wherever you sign in. Project sync is not available yet.")),
          h("button", { className: "shad-icon-btn shad-dialog-close", type: "button", "aria-label": "Close account dialog", onClick: () => setOpen(false) }, icon("close"))),
        h("form", { className: "shad-auth-form", onSubmit: submit },
          mode !== "profile" && h(React.Fragment, null,
            SOCIAL_AUTH_ENABLED && h("div", { className: "shad-auth-social" },
              h("button", { className: "shad-auth-social-button", type: "button", disabled: busy, onClick: () => socialSignIn("google") },
                h("span", { className: "shad-auth-google-mark", "aria-hidden": true }, "G"), "Continue with Google"),
              h("button", { className: "shad-auth-social-button", type: "button", disabled: busy, onClick: () => socialSignIn("apple") },
                "Continue with Apple")),
            SOCIAL_AUTH_ENABLED && h("div", { className: "shad-auth-divider" }, h("span", null, "or continue with email"))),
          (mode === "create" || mode === "profile") && h("div", { className: "shad-auth-field" }, h(Label, { htmlFor: "kefeAccountName" }, "Display name"), h(Input, { id: "kefeAccountName", type: "text", autoComplete: "name", minLength: 2, maxLength: 60, required: true, value: name, onChange: event => setName(event.target.value), "data-kefe-no-autosave": "true" })),
          mode !== "profile" && h("div", { className: "shad-auth-field" }, h(Label, { htmlFor: "kefeAccountEmail" }, "Email"), h(Input, { id: "kefeAccountEmail", type: "email", autoComplete: mode === "create" ? "email" : "username", maxLength: 254, required: true, value: email, onChange: event => setEmail(event.target.value), "data-kefe-no-autosave": "true" })),
          (mode === "create" || mode === "signin") && h("div", { className: "shad-auth-field" }, h(Label, { htmlFor: "kefeAccountPassword" }, "Password"), h(Input, { id: "kefeAccountPassword", type: "password", autoComplete: mode === "create" ? "new-password" : "current-password", minLength: mode === "create" ? 8 : undefined, maxLength: 256, required: true, value: password, onChange: event => setPassword(event.target.value), "data-kefe-no-autosave": "true" })),
          error && h("p", { className: "shad-auth-error", role: "alert" }, error),
          notice && h("p", { className: "shad-auth-local-note", role: "status" }, notice),
          h("p", { className: "shad-auth-local-note" }, mode === "profile" ? "Your display name is stored with your KEFE account." : "Sign in on another device to access your KEFE account. Your editor remains usable without signing in."),
          h("div", { className: "shad-auth-actions" },
            h(Button, { type: "submit", disabled: busy }, busy ? "Please wait…" : mode === "create" ? "Create account" : mode === "profile" ? "Save profile" : "Sign in"),
            mode !== "profile" && h(Button, { type: "button", variant: "ghost", className: "shad-auth-toggle", onClick: () => { setMode(mode === "create" ? "signin" : "create"); setError(""); setNotice(""); setPassword(""); } }, mode === "create" ? "Already registered? Sign in" : "New to KEFE? Create an account"))))));
}

function mountLogin() {
  if (!document.querySelector("#kefeSidebarUser") || document.getElementById("kefeCloudAccountRoot")) return;
  const host = document.createElement("div");
  host.id = "kefeCloudAccountRoot";
  document.body.append(host);
  createRoot(host).render(h(AuthSurface, { userHost: document.getElementById("kefeSidebarUser") }));
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mountLogin, { once: true });
else mountLogin();
