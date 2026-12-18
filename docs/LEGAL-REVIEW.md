# KEFE legal review (first pass)

Engineering audit of the repo as of `372ec41`, not legal advice. Have a lawyer (an Australian one, since the operator is in Queensland) review before launch, especially items 1 and 2. Items are ordered by exposure.

## 1. Lyrics sources (highest risk; partly addressed)

Originally `apps/web/app/editor.js` auto-fetched lyrics from LRCLIB, BetterLyrics, binimum and four LyricsPlus mirrors. LyricsPlus was asked for lyrics sourced from Apple, Musixmatch and Spotify (`source=apple,lyricsplus,musixmatch,spotify,musixmatch-word`), whose terms do not allow this use.

**Done (PR #57):** BetterLyrics, binimum and LyricsPlus are removed. Only LRCLIB remains, with an on-screen note that the lyrics come from a community database and the user must have the right to use them.

**Still open:**
- Lyrics are copyrighted (the words, separately from the music). Displaying and exporting them in videos without a licence is infringement risk. LRCLIB is community-contributed and, as far as I know, does not claim to hold licences for the lyrics; its terms need a written check.
- Wording in the terms must put lyric rights on the user (drafted in `apps/web/legal-src/terms.html`).
- Removing fetched word-level timing means Word and Karaoke modes use estimated timing for fetched lyrics.

Further options if you want to go beyond LRCLIB, strongest first:
1. Remove auto-fetch entirely. Users load their own lyrics (LRC, SRT, JSON, paste), and KEFE hosts none.
2. Auto-time user-supplied lyrics against the audio in the browser, or draft lyrics from the audio with an on-device speech model. Neither stores lyric text on a KEFE service.
3. License lyrics from a provider (Musixmatch and LyricFind run commercial APIs).

Do not build a KEFE-hosted lyric database: storing and serving lyrics makes KEFE the host.

## 2. User media and exported videos

Users load their own audio/video and export lyric videos. Copyright in the music and lyrics stays with the rightsholders, and posting an export to YouTube/Instagram/TikTok may need sync and master licences. KEFE is not the uploader, but:
- Terms of Use must put responsibility for rights on the user (draft in `apps/web/legal-src/terms.html`).
- Add a short notice at export: "Only export media you have the right to use."
- If project cloud storage or sharing is added, KEFE starts hosting user content: that needs a takedown process (Australian Copyright Act safe-harbour requirements for carriage service providers) and a designated contact.

## 3. Third-party artwork and metadata

- iTunes Search API (`itunes.apple.com`) is used for song and album search and artwork. Apple's terms restrict use of artwork and metadata; check the current API terms and attribution requirements. Artwork shown inside a user's own export is the user's responsibility, but KEFE should not redistribute or cache it server-side.
- Album art and track titles in the title card are third-party copyright and trademarks.

## 4. Trademarks and brand references

Effect labels and descriptions name third-party brands. The 2026-11-01 cleanup removed the legacy Instagram, Barbie and Brat renderers, leaving "Apple" as the only brand-named effect, plus SF Pro Display as a system-font fallback. Risks are low if the effects are original code that only evoke a style, but:
- Consider renaming or softening the remaining "Apple" label (for example "Music Player") if trademark exposure matters.
- Do not use brand logos or imply affiliation. Add a non-affiliation line to the footer/terms (drafted).
- Check that no effect copies trade dress, fonts that are not licensed, or protected artwork.

## 5. Privacy

KEFE runs in the browser. Data leaves the device only through these requests, which the privacy policy discloses:
- iTunes Search (search text)
- LRCLIB (title, artist, album, duration)
- jsDelivr and Hugging Face, only when the user presses **Auto-sync**: the Transformers.js library and a Whisper speech model are downloaded. Audio decoding and inference run locally and the audio is not uploaded.
- GitHub Pages hosting (visitor IP, logged by GitHub)
- AudD song recognition, only when the operator sets `KEFE_AUDIO_RECOGNITION_*` and a user uploads an audio file up to 10 MB. This uploads the user's audio file to a third party. Do not enable it without a consent prompt, and prefer a server-side proxy so the API token is not in the page.

The editor autosaves project controls and structured lyrics in local storage and uploaded media files in IndexedDB so the workspace can be restored on the same device. The current account UI uses Supabase Auth for email/password sign-up and sign-in; it stores display-name metadata and creates an RLS-protected profile row through the auth trigger. The Supabase client persists its auth session in browser local storage. Social OAuth is disabled. This account feature does not upload or sync project controls, lyrics, audio, video, or exports. The privacy draft must disclose Supabase as a recipient and distinguish cloud account/profile data from local project/media data. The draft is excluded from production Pages output until its placeholders are resolved and legal review is complete. No analytics or tracking cookies were found. The Apple lyric effect is rendered by KEFE canvas code; optional Auto-sync downloads its documented third-party code and model files only when requested.

**Open before publishing accounts:** confirm the deployed Supabase project's authentication settings, email-confirmation behavior, retention/deletion controls, and auth email configuration. The live project was inspected on 2026-12-18 and is in ap-south-1 (Mumbai, India); the RLS-protected profiles table and auth-user trigger are present. There are currently zero auth users and no storage buckets. Document a workable account-deletion process and complete the privacy notice with the operator's legal identity/contact details. Have an Australian privacy lawyer review the final notice. Do not claim cloud project storage or sync: it is not implemented.

If cloud storage, sharing or billing are added (`apps/api`, `packages/db`, Stripe packages in the workspace config), review these before launch: privacy policy update, Australian Privacy Act and APPs if turnover or data handling triggers it (the small-business exemption has limits), GDPR/UK GDPR and CCPA for overseas users, server-side data deletion, a payments processor agreement, refund policy under Australian Consumer Law, and GST/ABN details on invoices.

## 6. Licences and notices

- `LICENSE` is MIT for KEFE-authored code. Fine.
- `THIRD_PARTY_NOTICES.md` is current: the stale Three.js entry was removed, and Transformers.js (Apache-2.0) plus its Hugging Face speech model are documented as optional Auto-sync downloads. No gif.js or `am-lyrics` code remains.
- `THIRD_PARTY_NOTICES.md` lists bundled Google Fonts with OFL/Apache licence files. The six merged fonts whose source identities were not verified (AuraSerif, BlockParty, Boulder, BubblegumDisplay, Kefe Tracklist Cursive, VogueNoir) have been removed from the app and release bundle. The UI now falls back to licensed bundled fonts or system fonts. They must not be reintroduced until source licences, notices, and Reserved Font Name requirements are verified from the original build records.
- iOS app: Apple developer terms, App Store review (hosted-web-wrapper apps can be rejected under guideline 4.2), and Live Activity usage need review before distribution.
- PWA (PR #55): no new licensing impact; icons are derived from the KEFE logo.

## 7. Other

- The separate `Kefe-X-Downloader` repo downloads video from X. Downloading may breach X's terms and copyright law. Keep it clearly separate from KEFE, do not link it from KEFE, and do not ship it in any store.
- Australian Consumer Law: public claims must be accurate. The README says features are "under active development"; keep marketing consistent with what works.
- Accessibility (WCAG) is not a legal requirement for a hobby project but is for many commercial customers.

## Decisions needed from the owner

1. Keep LRCLIB as the only lyric source, or remove auto-fetch / license lyrics? (item 1)
2. Operator identity for Terms and Privacy: legal name or business name, ABN if any, contact email.
3. Confirm the deployed Supabase account configuration and account-deletion process; decide whether accounts should remain enabled until the privacy notice is approved. (item 5)
4. Will project sync, cloud storage or payments ship? (changes items 2 and 5)
5. Are you happy to rename the brand-named effects? (item 4)

## What is in this change

- `apps/web/legal-src/privacy.html`: draft privacy policy matching today's behaviour.
- `apps/web/legal-src/terms.html`: draft terms of use.
- This review.

Both pages have `[PLACEHOLDER]` fields and a draft banner. They are not linked from the editor yet.
