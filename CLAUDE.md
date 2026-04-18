# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

ReadIt2Me is a Chrome extension (Manifest V3) that reads selected text aloud using the Xiaomi Mimo v2-tts API. It supports Chinese text-to-speech with multiple voice styles, long text chunking, and audio history.

## Architecture

This is a vanilla JavaScript Chrome extension — no build tools, no bundler, no frameworks. All files are loaded directly by the browser.

### Core Flow

1. **content.js** — Content script injected into all pages. Only responsibility: respond to `GET_SELECTED_TEXT` messages with `window.getSelection()`.

2. **background.js** — Service worker that acts as the central message router. Handles:
   - `SYNTHESIZE` — calls Xiaomi Mimo TTS API (`https://api.xiaomimimo.com/v1/chat/completions`), returns base64 WAV audio
   - `GET_SETTINGS` / `SPLIT_TEXT` — settings and text chunking
   - `ADD_TO_HISTORY` / `GET_HISTORY` / `DELETE_HISTORY_ITEM` / `CLEAR_HISTORY` — CRUD on `chrome.storage.local`
   - `MERGE_CHUNKS` / `MERGE_HISTORY_AUDIO` — WAV binary merge (parses raw WAV headers, concatenates data chunks, rebuilds header)
   - Contains WAV parsing/creation helpers (`parseWav`, `createWavFile`, `arrayBufferToBase64`)

3. **popup.js** + **popup.html** — Main UI. Two tabs: "当前记录" (current playback with synthesized chunks) and "历史记录" (history). Coordinates synthesis, chunk playback, and history management by messaging background.js.

4. **audioQueue.js** — `AudioQueue` class managing sequential HTML5 Audio playback. Supports play/pause/stop, progress callbacks, and a `singlePlayMode` that stops after one chunk instead of auto-advancing.

5. **settings.js** + **settings.html** — Options page. Stores API key, voice, styles (checkboxes for ~14 style options like 台湾腔, 东北话, etc.), and chunk size in `chrome.storage.local`.

6. **history.js** — Standalone ES module with `export` functions for history CRUD. **Note:** This module is NOT imported by any other file — `background.js` duplicates the same logic inline. The `history.js` module appears to be extracted but unused.

### Message Protocol

All communication between popup/content/background uses `chrome.runtime.sendMessage` / `chrome.runtime.onMessage`. Messages have a `type` string field and optional data fields. The background service worker is the single handler for all message types.

### Audio Storage

Audio is stored as base64-encoded data URLs (`data:audio/wav;base64,...`) in `chrome.storage.local`. History is capped at 20 items. Long texts are chunked (default 100 chars) and each chunk is synthesized separately; chunks can be merged into a single WAV file for history storage.

## Development

### Loading the Extension

1. Open `chrome://extensions/`
2. Enable "Developer mode"
3. Click "Load unpacked" → select the project root directory
4. After code changes, click the reload button on the extension card

### No Build Step

All files are plain JS/CSS/HTML. Edit and reload — no compilation or bundling needed.

### Testing

There is a `tests/` directory but it is currently empty. The `node -c` syntax check (`node -c content.js`) is available as a basic validation via the configured permissions.

### Key Configuration

- **manifest.json** — Extension manifest (Manifest V3). Permissions: `activeTab`, `storage`.
- **.claude/settings.local.json** — Claude Code permissions for this project.

## Important Implementation Details

- **API key** is stored in `chrome.storage.local` (not synced), configured via the settings page.
- **WAV merge** operates at the binary level — it parses the 44-byte WAV header, validates that all chunks share the same sample rate/channels/bit depth, then concatenates the raw audio data and rebuilds the header.
- **Text chunking** in `background.js:splitTextIntoChunks` splits by character count only (no sentence-boundary awareness — there's a TODO for this).
- **history.js** uses ES module `export` syntax but is never imported. The background service worker has its own duplicate implementation of the same history and WAV merge logic.
