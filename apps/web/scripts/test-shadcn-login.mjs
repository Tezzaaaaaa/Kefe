import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { createServer } from "vite";

const dom = new JSDOM(`<!doctype html><html><body><header class="kefe-sidebar"><div id="kefeSidebarUser"></div></header><button type="button" data-kefe-account-open>Sign in from Settings</button></body></html>`, { url: "http://localhost/", pretendToBeVisual: true });
for (const key of ["window", "document", "HTMLElement", "HTMLInputElement", "HTMLButtonElement", "Element", "Node", "DocumentFragment", "MutationObserver", "Event", "KeyboardEvent", "MouseEvent", "CustomEvent", "getComputedStyle", "navigator", "localStorage"]) {
  Object.defineProperty(globalThis, key, { configurable: true, value: dom.window[key] });
}
globalThis.requestAnimationFrame = dom.window.requestAnimationFrame.bind(dom.window);
globalThis.cancelAnimationFrame = dom.window.cancelAnimationFrame.bind(dom.window);
globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
globalThis.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
dom.window.confirm = () => true;
const server = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true }, appType: "custom" });
const tick = (ms = 90) => new Promise(resolve => setTimeout(resolve, ms));
const inputValue = (id, value) => {
  const input = document.getElementById(id);
  const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, "value").set;
  setter.call(input, value);
  input.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
};
async function waitFor(selector) {
  const until = Date.now() + 3000;
  while (!document.querySelector(selector) && Date.now() < until) await tick(30);
  assert.ok(document.querySelector(selector), `expected ${selector}`);
  return document.querySelector(selector);
}
try {
  await server.ssrLoadModule("/beui-src/shadcn-login.js");
  if (document.readyState === "loading") document.dispatchEvent(new Event("DOMContentLoaded"));
  const chip = await waitFor("#kefeSidebarUser .kefe-account-trigger");
  assert.match(chip.textContent, /Local account/);
  assert.equal(chip.dataset.slot, "sidebar-menu-button", "account trigger uses the shadcn sidebar menu button primitive");

  document.querySelector("[data-kefe-account-open]").click();
  await waitFor('[role="dialog"]');
  assert.match(document.querySelector('[role="dialog"]').textContent, /not connected to a KEFE server/i);
  document.querySelector(".shad-auth-toggle").click();
  await waitFor("#kefeAccountName");
  assert.equal(document.querySelectorAll("[data-slot=label]").length, 3);
  assert.equal(document.querySelectorAll("[data-kefe-no-autosave]").length, 3);
  inputValue("kefeAccountName", "Avery Example");
  inputValue("kefeAccountEmail", "avery@example.test");
  inputValue("kefeAccountPassword", "correct horse battery");
  document.querySelector(".shad-auth-form").dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true }));
  await waitFor("#kefeSidebarUser .kefe-account-name");
  await tick(350);
  assert.equal(document.querySelector("#kefeSidebarUser .kefe-account-name").textContent, "Avery Example");
  const savedAccounts = JSON.parse(localStorage.getItem("kefe.accounts.local.v1"));
  assert.equal(savedAccounts.length, 1);
  assert.equal(savedAccounts[0].email, "avery@example.test");
  assert.ok(savedAccounts[0].salt && savedAccounts[0].passwordHash);
  assert.ok(!JSON.stringify(savedAccounts).includes("correct horse battery"), "password is never stored in plaintext");
  assert.equal(JSON.parse(localStorage.getItem("kefe.session.v1")).accountId, savedAccounts[0].id);
  assert.equal(localStorage.getItem("kefe.project.autosave.v1"), null, "account fields do not leak into project autosave");
  assert.equal(document.querySelector('[role="dialog"]'), null, "account dialog closes after creation");

  // Verify the stored PBKDF2 verifier on a later sign-in, not just the create flow.
  localStorage.removeItem("kefe.session.v1");
  window.dispatchEvent(new CustomEvent("kefe-local-account-change", { detail: { account: null } }));
  window.dispatchEvent(new CustomEvent("kefe-account-open", { detail: { mode: "signin" } }));
  await waitFor('[role="dialog"]');
  inputValue("kefeAccountEmail", "avery@example.test");
  inputValue("kefeAccountPassword", "correct horse battery");
  document.querySelector(".shad-auth-form").dispatchEvent(new dom.window.Event("submit", { bubbles: true, cancelable: true }));
  await tick(500);
  assert.equal(JSON.parse(localStorage.getItem("kefe.session.v1")).accountId, savedAccounts[0].id);
  assert.equal(document.querySelector("#kefeSidebarUser .kefe-account-name").textContent, "Avery Example");
  assert.equal(document.querySelector('[role="dialog"]'), null);

  const workspaceSource = readFileSync(new URL("../app/ui/workspace-state.js", import.meta.url), "utf8");
  assert.match(workspaceSource, /data-kefe-no-autosave/);
  const resetBody = workspaceSource.slice(workspaceSource.indexOf("async function resetWorkspace()"), workspaceSource.indexOf("\n  function status("));
  assert.doesNotMatch(resetBody, /kefe\.session\.v1|SESSION_KEY/, "Reset KEFE must leave the separate account session intact");
  console.log("PASS: local account create/sign-in, PBKDF2 password verifier, session and autosave isolation");
} finally {
  await server.close();
  dom.window.close();
}
