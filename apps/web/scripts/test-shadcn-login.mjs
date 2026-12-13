import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const auth = readFileSync(new URL("beui-src/shadcn-login.js", root), "utf8");
const migration = readFileSync(new URL("../../../supabase/migrations/20261213000100_kefe_profiles.sql", import.meta.url), "utf8");
const html = readFileSync(new URL("editor.source.html", root), "utf8");

assert.match(auth, /@supabase\/supabase-js/);
assert.match(auth, /createClient\("https:\/\/saiovzoyjfscetddrved\.supabase\.co"/);
assert.match(auth, /sb_publishable_/);
assert.match(auth, /signUp\(/);
assert.match(auth, /signInWithPassword\(/);
assert.match(auth, /signInWithOAuth\(/);
assert.match(auth, /socialSignIn\("google"\)/);
assert.match(auth, /socialSignIn\("apple"\)/);
assert.match(auth, /updateUser\(/);
assert.match(auth, /auth\.signOut\(/);
assert.match(auth, /storageKey: "kefe\.supabase\.auth\.v1"/);
assert.match(auth, /createPortal/);
assert.match(auth, /DropdownMenu/);
assert.doesNotMatch(auth, /kefe\.accounts\.local|passwordHash|PBKDF2|service_role|secret_key/i);
assert.match(migration, /enable row level security/i);
assert.match(migration, /auth\.uid\(\)\) = id/i);
assert.match(migration, /references auth\.users\(id\) on delete cascade/i);
assert.match(migration, /security definer/i);
assert.match(migration, /on auth\.users/i);
assert.match(html, /shadcn-login\.js\?v=supabase-auth-lazy-20261213-3/);
console.log("PASS: Supabase Auth wiring, shadcn account UI, profile RLS migration and editor entrypoint.");
