# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [4.3.0] - 2026-12-26

### Added

- **Slash commands.** `client.commands.register({ name, description, options })` (or `SlashCommandBuilder`) declares the "/" commands of the bot. The list shows up in the chat when someone types `/`, with guided options (text, numbers, yes/no, member, channel, role, choices). Commands removed from the code disappear from the chat at the next start.
- **`interactionCreate`** with `CommandInteraction`, `ButtonInteraction`, `SelectInteraction` and `ModalInteraction`: `reply()`, `deferReply()`, `editReply()`, `deleteReply()`, `followUp()`, `update()`, `deferUpdate()`, `showModal()`. An answer can be `ephemeral`: only the person who acted sees it.
- **Buttons, menus and forms**: `ActionRowBuilder`, `ButtonBuilder`, `SelectMenuBuilder`, `ModalBuilder`, and `components` in `send()`, `reply()` and `edit()`.
- **Files and polls**: `send({ files: ["./image.png"] })`, `client.uploadFile()`, `send({ poll: { question, options } })`, `message.closePoll()`.
- `message.components`, `message.poll`, `message.interaction`.
- Events that were ignored: `messageBulkDelete`, `pollUpdate`, `emojiCreate`, `emojiDelete`, `guildEventsUpdate`, `guildSoundsUpdate`, `guildRaidAlert`, `guildRaidUpdate`, `voiceMoved`, `voiceSoundboard`, `forumPostCreate`, `forumPostUpdate`, `forumPostDelete`.
- `PermissionFlags` now has every permission of BloumeChat, including `USE_APPLICATION_COMMANDS`.

### Fixed

- **A refused message was reported as a timeout after 10 seconds.** `send()` and `reply()` now reject at once with a `BloumeChatGatewayError` that carries the reason.
- `message.edit()`, `delete()` and `react()` wait for the answer of the server and reject when they are refused, instead of always succeeding.
- `message.edit("text")` no longer removes the embeds: what is left out stays as it is.
- `dmNew` works again: it fires for the first message of a private conversation since the bot started.

### Changed

- **License**: the SDK is now under the proprietary license of Bloume SAS, as the BloumeChat Terms of Service state. Building bots and applications for BloumeChat stays free. Versions up to 4.2.1 keep the ISC license.

### Changed

- **Package renamed from `bloumechat` to `@bloume/chat`** under the official `bloume` npm organization (`publishConfig.access = "public"`). Update your dependencies and imports from `"bloumechat"` to `"@bloume/chat"`.

## [4.2.0] - 2026-09-26

### Fixed

- **`Member.kick()` / `Member.ban()` always failed — they called a REST endpoint that never existed.** Kicking and banning a member (like the "Kick"/"Ban" buttons in the web app) only ever shipped as the `server:kick`/`server:ban` Socket.IO events — there is no `DELETE`/`PUT` route for it under `/servers/:id/members`/`/bans`. Both methods now emit the same Socket.IO events the web app uses, over an ack-based helper (`emitWithAck`) that resolves/rejects based on the server's response instead of firing REST calls into the void.
- **`Member.edit()` (and therefore `setNickname()`/`addRole()`/`removeRole()`) targeted the wrong ID.** It PATCHed `/servers/:serverId/members/:id` using the membership's own public ID, but that route expects the underlying **user's** public ID — every call 404'd with `common.api.user_not_found` unless the two IDs happened to coincide. Now uses `member.user.id`.
- **`Guild.unbanMember()` silently swallowed failures.** It fired `server:unban` without ever reading the ack, so a denied unban (missing permission, unknown user, ...) looked identical to a successful one from the caller's side. Now awaits the ack via `emitWithAck` and rejects with `BloumeChatGatewayError` on failure.
- **`messageReactionAdd` was a raw, undecoded passthrough of the server's full reaction-list snapshot** (`{ messagePublicId, reactions: [...] }`) on every single toggle — add or remove, from anyone. There was no way to tell what changed, who did it, or whether it was an add or a remove without hand-rolling your own diffing. A new internal `ReactionDiffTracker` now compares each snapshot against the last one seen per message and emits proper per-user events instead (see Added).

### Added

- **`messageReactionAdd(reaction, user, messagePublicId)` / `messageReactionRemove(reaction, user, messagePublicId)`** — replace the old single raw `messageReactionAdd(data: any)`. `reaction` is `{ emoji, messagePublicId, count }` (`count` reflects the emoji's total after this change). The very first snapshot ever seen for a message (nothing cached yet) is reported as a batch of adds — there's no way to distinguish "brand new" from "already there" without a history fetch, which the SDK doesn't do for reactions.
- **`Message.createReactionCollector(options?)`** — returns a `ReactionCollector` (`EventEmitter`) that fires `collect(reaction, user)` for every matching reaction until `options.time`/`options.max` is hit or `.stop()` is called, with an optional `options.filter`. For long-lived collection (polls, reaction-role menus); `awaitReactions()` (single resolution) is unchanged in behavior, just adapted internally to the new event shape.
- **`Member.hasRole(roleIdOrName)`** — checks by role ID or (case-insensitive) name, the latter via the guild's role cache.
- **`Member.isOwner`** (getter) and **`Guild.fetchOwner()`** — check/fetch the server owner without manually comparing `guild.ownerId` yourself.
- **`User.send(content)` / `Member.send(content)`** — shorthand for `createDM()` followed by sending on the resulting channel, accepting the same `string | EmbedBuilder | { content?, embeds?, replyToId? }` union as `Channel.send()`.
- **`GuildManager.getOrFetch(id)` / `MemberManager.getOrFetch(serverId, memberId)` / `RoleManager.getOrFetch(roleId)`** — cache-or-fetch helpers that return `undefined` instead of throwing when the fetch fails, for callers who'd rather not wrap every lookup in try/catch.
- **`client.loadCommands(directoryPath)`** — loads every command module (`.js`/`.cjs`/`.mjs`/`.ts`, default or named `command` export with a `name` + `execute`) in a directory into `client.commands`, replacing the `fs.readdirSync` + `Map` boilerplate every bot was hand-rolling. Dispatching on `messageCreate` (prefix parsing, cooldowns, permission checks) is left to the bot — the SDK only loads and stores.
- **`BloumeChatGatewayError`** — new error class for the ack-based Socket.IO actions above (`kick`/`ban`/`unban`). `.event` is the Socket.IO event name, `.code` is the raw error from the server (a dotted i18n key, e.g. `"servers.errors.cannot_kick_owner"` — this gateway channel is shared with the web app, which resolves that key itself) or `"TIMEOUT"` if no ack arrived within 10s.

### Changed

- **`Member.ban()`'s `options.deleteMessageDays: number` renamed to `options.deleteHistory: "none" | "1d" | "7d" | "14d" | "30d"`** to match what the server actually accepts — the old numeric option never corresponded to a real server parameter (ban() didn't work at all before this release, so there's no prior working behavior this changes).

## [4.1.0] - 2026-09-14

### Added

- **`client.voiceStates`** (`VoiceStateManager`) — a cache of every known user's current voice channel, built from the `voice:*` gateway events. Previously a bot had no way to answer "which voice channel is this member in?" (`member.voice` didn't exist) and had to hand-roll a `Map` from raw `voiceUserJoined`/`voiceUserLeft`/`voiceStateUpdate` events, exactly as seen in a third-party music bot's `voiceTracker.js`. Use `member.voice` (new getter, returns a `VoiceState | undefined`) instead.

### Fixed

- **Voice connect no longer hard-fails when frame-level E2EE setup breaks** — `VoiceConnection.connect()` now falls back to an unencrypted `room.connect()` if connecting with the server's E2EE key throws, instead of leaving the bot unable to join voice at all. This mirrors the fallback the browser client (`voice-manager.tsx`) already had; the bot SDK had none, so any issue with `@livekit/rtc-node`'s `encryption` room option (version skew, a malformed key, ...) on a server with `VOICE_E2EE_SECRET` configured — i.e. production — took down voice entirely for every bot, with no way for a bot author to opt out from outside the SDK.

## [4.0.0] - 2026-08-01

### Breaking

- **Removed bot profile-editing methods** — `client.updateProfile()`, `setAvatar()`, `setBanner()`, `setBio()`, and the `ProfileUpdateData` type no longer exist. A bot must never change its own username, bio, avatar, banner, or tag — that's reserved for a human via the BloumeChat app itself (Settings → My Account), even when triggered by the bot's own owner. Same principle as the existing no-`block()`/`follow()` rule, now extended to identity edits.

## [3.0.0] - 2026-07-27

### Breaking

- **Voice transport migrated from a peer-to-peer WebRTC mesh to BloumeChat's self-hosted LiveKit SFU** — the server-side mesh signaling relay (`voice:signal`) this SDK's voice module depended on has been removed; a bot on the 2.x voice API can no longer connect at all. `VoiceConnection` now opens exactly ONE connection to the LiveKit server per channel (via `@livekit/rtc-node`) instead of one `RTCPeerConnection` per other participant — no more O(N) connection/CPU cost per bot.
  - **Removed**: `VoicePeerConnection` (mesh-only, no SFU equivalent needed — LiveKit handles per-participant routing internally). `IceServerData` / `VoiceConnectionOptions.iceServers` (LiveKit manages its own ICE/TURN; `GET /voice/ice-servers` still exists server-side but is no longer called by this SDK). `WebRTCSignalData` / `WebRTCSignalReceived` types.
  - **Renamed event**: `audioPacket` (raw Opus RTP payload) → `audioFrame` (`(userPublicId, samples: Int16Array, sampleRate, channels)`, already-decoded PCM — LiveKit's engine does the Opus decode for you now, arguably more useful for speech-to-text use cases).
  - **New dependency**: `@livekit/rtc-node` (official LiveKit Node SDK, native bindings via NAPI-RS). **Removed dependencies**: `werift`, `opusscript` (mesh-specific, no longer used).
  - `AudioPlayer`'s internal pipeline changed from FFmpeg → Opus-encode → raw RTP to FFmpeg → PCM frames → `AudioSource.captureFrame()` (LiveKit encodes Opus itself) — no public API change for `play()`/`pause()`/`resume()`/`stopPlaying()`/`setVolume()`.
  - Frame-level E2EE (LiveKit's Insertable-Streams-based encryption) is applied automatically when the server has `VOICE_E2EE_SECRET` configured — no SDK-side opt-in needed.

## [2.1.0] - 2026-07-16

### Added

- **Voice channel support** — a bot can now join a voice channel and speak (play music, TTS, sound effects…), similar to `@discordjs/voice`:
  - `Channel.join(options?)` / `Channel.leave()` on a `"VOICE"` channel, backed by a new `client.voice` (`VoiceManager`).
  - `VoiceConnection`: `play()`/`pause()`/`resume()`/`stopPlaying()`/`setVolume()` for audio playback (decoded via FFmpeg + Opus, matching BloumeChat's WebRTC mesh voice architecture — one real `RTCPeerConnection` is opened per other participant in the channel, there is no SFU), `setMuted()`/`setDeafened()`, `participants`, and events (`userJoined`, `userLeft`, `userStateUpdate`, `playerStart`, `playerFinish`, `audioPacket` for raw incoming Opus, `error`).
  - New client events: `voiceUserJoined`, `voiceUserLeft`, `voiceUserState`, `voiceIncomingCall`, `voiceCallCancelled` — previously only `voiceStateUpdate` was forwarded.
  - New error class `BloumeChatVoiceError`.
  - New runtime dependencies: `werift` (pure TS/JS WebRTC — no native build step), `prism-media`, `opusscript`. **Requires FFmpeg to be installed** on the machine running the bot for `play()` to work (see the [Voice guide](https://dev.bloume.chat/guide/voice)).
  - See the [Voice guide](https://dev.bloume.chat/guide/voice) and [Voice API reference](https://dev.bloume.chat/api/voice).

## [2.0.0] - 2026-07-05

### Breaking

- **Removed `client.fetchNotifications()`, the `Notification` structure, and the `notificationNew` event.** A bot should not have read access to the personal notification inbox of the account it runs as (mentions, friend requests, server invites…) — this was personal user data, not a bot-appropriate resource. If you need to react to a mention, listen to `messageCreate` and inspect `message.mentions` instead.
- **`guildUpdate`/`guildDelete`/`guildMemberUpdate` now emit typed instances (`Guild`/`Member`) instead of the raw socket payload** (falls back to the raw payload only if the entry wasn't in cache, e.g. after a process restart). Code that read `data.serverPublicId`/`data.memberPublicId` directly off these event payloads needs to switch to the instance's properties (`guild.id`, `member.serverId`, `member.user.id`, etc).

### Fixed

- **`client.guilds.cache` was never updated on server rename or on the bot being removed/leaving a server** — `guildUpdate` didn't patch the cached `Guild`'s `name`/`icon`, and `guildDelete` (via `server:deleted`/`server:you_removed`/`server:you_left`) never removed the entry, so a departed server stayed in `client.guilds.cache` forever.
- **`client.users.cache` was never updated on profile/presence changes** — `userUpdate` and `presenceUpdate` now patch the cached `User`'s `username`/`tag`/`avatar`/`status`.
- **`guildMemberUpdate` now reflects the actual new roles/nickname** — the raw socket payload only ever carried ids, so the SDK now refetches the member and emits the up-to-date `Member`.

## [1.6.0] - 2026-07-05

### Added
- `guildCreate` event: fired when the bot is added to a new server, via a new `server:joined` socket event — the `Guild` is already in `client.guilds.cache` by the time the listener runs. Previously there was no way for a bot to react to being added to a server in real time.

### Fixed
- **`client.members.cache` was never actually updated on member join/leave/kick/ban.** `guildMemberAdd`/`guildMemberRemove` were re-emitted from the socket payload as-is without touching the cache, so `client.members.cache` silently went stale the moment any member joined or left. `GatewayManager` now constructs/caches a real `Member` on `server:member_add` and removes the matching cached entry (matched by the underlying user's publicId, since the removal payloads don't carry the member row's own id) on `server:member_remove`/`server:member_removed`. `guildMemberAdd` now emits the `Member` instance instead of the raw payload.
- **`Message#fetchReactions()` returned the raw nested API response instead of the flat `ReactionUserDTO[]` its own type signature promised**, silently breaking at runtime for any consumer that trusted the types (e.g. `reactions[0].userName` was `undefined`). It now correctly filters to the requested emoji's group and flattens `users` to `{ userPublicId, userName, userImage }`.
- **`ChannelManager.fetch()` / `UserManager.fetch()` were unusable** — `GET /channels/:id` and `GET /users/:id` were never implemented on the BloumeChat API, so both calls resolved against the platform's HTML 404 page instead of JSON. Added the missing routes server-side; both methods now work as documented.

### Removed
- The platform no longer auto-posts a `"**{app}** a rejoint le serveur !"` system message when a bot is added via OAuth2 — this was unsolicited and not something a bot author could opt out of. Use the new `guildCreate` event if you want a bot-authored welcome message instead.

## [1.5.0] - 2026-07-05

### Added
- `errors/`: `BloumeChatError` (base), `BloumeChatAPIError`, `RateLimitError`, `BloumeChatAuthError`, `BloumeChatTimeoutError` — typed errors instead of generic `Error` throws, so consumers can `instanceof`-check failure modes.
- `guild.invites` (`InviteManager`), `guild.emojis` (`EmojiManager`), `channel.webhooks` (`WebhookManager`) — cached managers following the existing `RoleManager` pattern. `EmojiManager` also adds emoji creation, which wasn't previously exposed.
- Per-route rate-limit buckets in the REST layer: a 429 on one resource (e.g. a busy channel) no longer delays requests to unrelated resources.
- Vitest test suite (76 tests) covering the client, REST layer (including the new rate-limit buckets), gateway wiring, permissions, `Collection`, `EmbedBuilder`, `Role`, `Member`, `Channel`, and the three new managers.
- ESLint + Prettier, wired into CI.
- `CONTRIBUTING.md`, `SECURITY.md`, GitHub issue/PR templates, Dependabot config.
- CI/CD: automatic npm publishing (with [provenance](https://docs.npmjs.com/generating-provenance-statements)) on a version bump to `main`, GitHub Release + git tag created automatically.

### Changed
- Split the 680-line monolithic `bloumechat.ts` into `rest/RestManager.ts` (REST traffic), `gateway/GatewayManager.ts` (WebSocket event dispatch), and `types.ts` (shared interfaces). Public API unchanged.
- Every method that returned `any`/`any[]` now returns a precise type (`structures/dto.ts`), derived from the actual API response shapes.
- `Channel.fetchMessages()` / `search()` / `fetchPins()` and `BloumeChat.searchMessages()` now wrap results in `Message` instances (previously raw JSON), matching the rest of the SDK.
- Replaced every lazy `require()` (used to dodge circular imports) with real static imports — traced through the actual dependency graph so `Guild`/`Channel`/etc. only need to be imported as *types* in most places, breaking the runtime cycle entirely.
- Minimum supported Node version raised to 20 (Node 18 is EOL and incompatible with the test tooling).
- `tsconfig.json`: added `noUnusedLocals`, `noUnusedParameters`, `noImplicitReturns`, `noUncheckedIndexedAccess`.
- `package.json`: added `sideEffects: false`, `exports` map, `repository`/`homepage`/`bugs`/`engines`.

### Fixed
- `Guild.fetchInvites()` called the invites endpoint without `?all=true`, which returns only the caller's own invite rather than the server-wide list the method is documented (and expected) to return — it silently always resolved to `[]`.
- `toJSON()`/`console.log()` on a `BloumeChat` client threw `TypeError: Converting circular structure to JSON` as soon as any manager had cached data, because the redaction shortcut spread `this` directly, keeping circular `structure.client === this` references intact.
- `GuildManager.fetchAll()` fetched each guild's own member twice per guild (once into an unused variable, then again via `MemberManager.fetch()`) on every login/guild fetch.
- `Role.ts` imported `Guild` and `ALL_PERMISSIONS` without using either.

## [1.4.2] - 2026-07-04

### Changed
- Trimmed the README's full A-Z API reference (Message/Channel/Guild/Permissions/EmbedBuilder sections) down to a single login + `messageCreate` quickstart example, linking to [dev.bloume.chat](https://dev.bloume.chat) for the full API reference instead of duplicating it.

## [1.4.1] - 2026-07-04

### Added
- `.gitignore`, `LICENSE` (ISC), professional CI/CD workflows (typecheck/build matrix, automatic npm publishing with provenance on a version bump).
- README: npm version/downloads/CI/provenance badges, a Provenance & Supply Chain Security section.
- README footer version now auto-syncs with `package.json` via an `npm version` lifecycle script, checked in CI so the two can't silently drift.

## [1.4.0] and earlier

Released between **2026-02-18** (`1.0.0`) and **2026-07-02** (`1.4.0`) — this CHANGELOG was introduced in `1.4.1`, so detailed per-version notes for this range aren't available. For reference, the versions published to npm in this range: `1.0.0`–`1.0.20`, `1.1.0`, `1.2.0`–`1.2.4`, `1.3.0`, `1.4.0`. See the npm package page's version history for exact publish dates.
