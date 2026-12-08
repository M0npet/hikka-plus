Hikka Plus — notes to reviewer (short; AMO limit 3000 chars). Full notes: store/amo/reviewer-notes.md in the source archive and at https://github.com/M0npet/hikka-plus/blob/main/store/amo/reviewer-notes.md

WHAT: unofficial extension for hikka.io (Ukrainian anime/manga tracker). On title pages it adds, in its own Shadow DOM (<hikka-plus-*>), a "Watch" block with third-party player iframes and a "Chapters" block + overlay reader for manga/novels from Ukrainian sites. No own server, no analytics, no remote code.

TEST: open an anime at https://hikka.io/anime → "Перегляд" block under the description; a manga at https://hikka.io/manga → "Розділи", click a chapter → reader. Toolbar icon → settings. Hikka sign-in is optional.

BUILD: Node 22, npm 10. npm ci && npm run build-for-amo → .output/firefox-mv2 (WXT 0.21, preact/compat). Since 0.7.7 release builds have NO Hikka OAuth client (sign-in disabled, env WXT_HIKKA_CLIENT_* empty) — build with nothing set for a byte-identical result.

PERMISSIONS
- storage; alarms — every 15–180 min check for new episodes (api.mikai.me public API) and new chapters (same source request as opening the title) for ≤40 titles the user followed; count on the icon; toggles in settings.
- optional notifications — only if the user enables them.
- hikka.io content script; api.hikka.io — title data, public schedule/episodes/franchise; list updates only with the user's OAuth consent.
- Ukrainian manga/novel sources (allowlist in src/core/hosts.ts), api.mikai.me, animeon.club, api.aniskip.com, animefillerlist.com, drbryanman.github.io (VOC-ALL JSON, daily) — requests from background, credentials: 'omit'.
- Content script in player iframes (ashdi, moonanime, fenixplay) — only in our iframe (name "hikka-plus"), only on request from hikka.io: 32×18 frame colours for the ambient glow; changes only video.currentTime on "Skip". No stream extraction, no UI changes.
- hikka-bridge.js (web_accessible, hikka.io only) — reads/invalidates Hikka's own React Query cache; no DOM changes.
- optional http/https host permissions, requested per origin by a click: (a) device lighting (user-entered local TV/WLED/Hue/Razer, + websiteContent); (b) user-defined reading sources — the user enters a site + CSS selectors (data, not code); background fetches only origins from that list that were granted. User-added player URLs: iframes with sandbox (no top navigation, no popups).

DATA COLLECTION: required browsingActivity (opened title slug/names to Hikka API, sources, Mikai, AnimeON, AniSkip). Optional authenticationInfo + websiteActivity (Hikka OAuth, list updates) — requested on "Увійти" in the settings page; without consent nothing is sent to Hikka. Optional websiteContent (lighting). Policy: PRIVACY.md.

LINTER: innerHTML warnings come from preact/compat dangerouslySetInnerHTML; our only use is novel chapter text, sanitized with DOMPurify (src/features/reader/views.tsx).
