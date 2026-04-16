# ReadIt2Me Chrome Extension

A Chrome extension that reads selected text aloud using Xiaomi Mimo v2-tts API.

## Features

- Select any text on a webpage and have it read aloud
- Multiple voice styles (台湾腔, 变快, 变慢, 活泼, 温柔)
- Sequential audio playback for long texts
- Pause/Resume/Stop controls
- Configurable settings (API key, voice, styles, chunk size)

## Installation

1. Open Chrome and go to `chrome://extensions/`
2. Enable "Developer mode" (toggle in top right)
3. Click "Load unpacked"
4. Select the `readIt2me` directory

## Configuration

1. Click the extension icon in Chrome toolbar
2. Click "Settings" link
3. Enter your Xiaomi Mimo API key
4. Select your preferred voice and styles
5. Click "Save Settings"

## Usage

1. Select text on any webpage
2. Click the ReadIt2Me extension icon
3. Click "Play" to start reading
4. Use Pause/Stop buttons to control playback

## API

Uses Xiaomi Mimo v2-tts API. Text is automatically split into chunks (default 100 characters) for synthesis.

## Files

- `manifest.json` - Extension manifest
- `background.js` - Service worker for API calls
- `content.js` - Content script for text selection
- `popup.html/css/js` - Popup UI
- `settings.html/css/js` - Settings page
- `audioQueue.js` - Audio queue manager
