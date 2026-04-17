# ReadIt2Me Chrome Extension Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a Chrome extension that reads selected text aloud using Xiaomi Mimo v2-tts API, with configurable voice/style and sequential audio playback.

**Architecture:** Chrome extension with:
- Content script for text selection
- Background script for API calls
- Popup UI for playback controls
- Settings page for default configuration
- Audio queue manager for sequential playback

**Tech Stack:** Chrome Extension Manifest V3, Vanilla JS, HTML/CSS

---

## File Structure

```
readIt2me/
├── manifest.json           # Extension manifest
├── popup.html              # Main popup UI
├── popup.js                # Popup logic
├── popup.css               # Popup styles
├── settings.html           # Settings page
├── settings.js             # Settings logic
├── settings.css            # Settings styles
├── background.js           # Background script for API calls
├── content.js              # Content script for text selection
├── styles/
│   └── fonts.css           # Font definitions
├── assets/
│   └── icon-*.png          # Extension icons (16,48,128)
├── docs/
│   └── superpower/plans/   # This plan
└── tests/
    ├── popup.test.js
    ├── settings.test.js
    └── audioQueue.test.js
```

---

## API Contract (from xiaomi-mimo-tts-demo)

**Endpoint:** `POST https://api.xiaomimimo.com/v1/chat/completions`

**Headers:**
```
Authorization: Bearer {API_KEY}
Content-Type: application/json
```

**Request Body:**
```json
{
  "model": "mimo-v2-tts",
  "messages": [
    {
      "role": "assistant",
      "content": "<style>style1,style2</style>text to synthesize"
    }
  ],
  "audio": {
    "format": "wav",
    "voice": "default_zh"
  }
}
```

**Response:**
```json
{
  "choices": [{
    "message": {
      "audio": {
        "data": "<base64-encoded-wav>",
        "transcript": "..."
      }
    }
  }]
}
```

**Notes:**
- Style is comma-separated if multiple: `"台湾腔,变快"`
- Voice defaults to `"default_zh"`
- Audio format is WAV (base64 encoded)

---

## Task Breakdown

### Task 1: Chrome Extension Shell (manifest, icons, basic structure)

**Files:**
- Create: `manifest.json`
- Create: `assets/icon-16.png`, `assets/icon-48.png`, `assets/icon-128.png`

- [ ] **Step 1: Create manifest.json**

```json
{
  "manifest_version": 3,
  "name": "ReadIt2Me",
  "version": "1.0.0",
  "description": "Text-to-speech reader using Xiaomi Mimo v2-tts",
  "permissions": ["activeTab", "storage"],
  "action": {
    "default_popup": "popup.html",
    "default_icon": {
      "16": "assets/icon-16.png",
      "48": "assets/icon-48.png",
      "128": "assets/icon-128.png"
    }
  },
  "background": {
    "service_worker": "background.js"
  },
  "content_scripts": [{
    "matches": ["<all_urls>"],
    "js": ["content.js"]
  }],
  "options_page": "settings.html"
}
```

- [ ] **Step 2: Create placeholder icons**

Use any SVG-to-PNG conversion or create simple colored squares as placeholder icons. Document that real icons should replace these.

- [ ] **Step 3: Test extension loads**

Open `chrome://extensions/`, enable "Developer mode", click "Load unpacked", select the extension directory. Verify no errors.

- [ ] **Step 4: Commit**

```bash
git init && git add manifest.json assets/ && git commit -m "feat: initial Chrome extension shell"
```

---

### Task 2: Settings Page (API key, voice, styles configuration)

**Files:**
- Create: `settings.html`
- Create: `settings.css`
- Create: `settings.js`

- [ ] **Step 1: Write failing test for settings save/load**

```javascript
// tests/settings.test.js
test('saves and loads API key', async () => {
  await saveSettings({ apiKey: 'test-key' });
  const settings = await loadSettings();
  assertEquals(settings.apiKey, 'test-key');
});

test('saves and loads voice preference', async () => {
  await saveSettings({ voice: 'custom_voice' });
  const settings = await loadSettings();
  assertEquals(settings.voice, 'custom_voice');
});

test('saves and loads multiple styles', async () => {
  await saveSettings({ styles: ['台湾腔', '变快'] });
  const settings = await loadSettings();
  assertEquals(settings.styles, ['台湾腔', '变快']);
});

test('uses defaults when no settings saved', async () => {
  const settings = await loadSettings();
  assertEquals(settings.voice, 'default_zh');
  assertEquals(settings.chunkSize, 100);
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx jest settings.test.js` or manual testing
Expected: FAIL with "saveSettings not defined"

- [ ] **Step 3: Implement settings.js**

```javascript
// settings.js
const DEFAULT_SETTINGS = {
  apiKey: '',
  voice: 'default_zh',
  styles: [],
  chunkSize: 100
};

async function loadSettings() {
  const result = await chrome.storage.local.get(DEFAULT_SETTINGS);
  return result;
}

async function saveSettings(settings) {
  await chrome.storage.local.set(settings);
}

// Populate form from stored settings
async function initializeSettingsForm() {
  const settings = await loadSettings();
  document.getElementById('apiKey').value = settings.apiKey;
  document.getElementById('voice').value = settings.voice;
  document.getElementById('chunkSize').value = settings.chunkSize;

  // Style checkboxes - predefined list of available styles
  const availableStyles = ['台湾腔', '变快', '变慢', '活泼', '温柔'];
  const styleContainer = document.getElementById('styleCheckboxes');
  availableStyles.forEach(style => {
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.value = style;
    checkbox.id = `style-${style}`;
    if (settings.styles.includes(style)) checkbox.checked = true;

    const label = document.createElement('label');
    label.htmlFor = `style-${style}`;
    label.textContent = style;

    styleContainer.appendChild(checkbox);
    styleContainer.appendChild(label);
    styleContainer.appendChild(document.createElement('br'));
  });
}

// Save on form submit
document.addEventListener('DOMContentLoaded', () => {
  initializeSettingsForm();
  document.getElementById('settingsForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const styles = [...document.querySelectorAll('#styleCheckboxes input:checked')]
      .map(cb => cb.value);
    await saveSettings({
      apiKey: document.getElementById('apiKey').value,
      voice: document.getElementById('voice').value,
      chunkSize: parseInt(document.getElementById('chunkSize').value, 10),
      styles
    });
    document.getElementById('status').textContent = 'Settings saved!';
  });
});
```

- [ ] **Step 4: Create settings.html**

```html
<!DOCTYPE html>
<html>
<head>
  <title>ReadIt2Me Settings</title>
  <link rel="stylesheet" href="settings.css">
</head>
<body>
  <h1>ReadIt2Me Settings</h1>
  <form id="settingsForm">
    <div class="form-group">
      <label for="apiKey">API Key:</label>
      <input type="password" id="apiKey" required placeholder="Enter your Xiaomi Mimo API key">
    </div>

    <div class="form-group">
      <label for="voice">Voice:</label>
      <select id="voice">
        <option value="default_zh">Default Chinese</option>
        <option value="custom_voice">Custom Voice</option>
      </select>
    </div>

    <div class="form-group">
      <label>Styles (select multiple):</label>
      <div id="styleCheckboxes"></div>
    </div>

    <div class="form-group">
      <label for="chunkSize">Chunk Size (characters):</label>
      <input type="number" id="chunkSize" value="100" min="50" max="500">
    </div>

    <button type="submit">Save Settings</button>
    <span id="status"></span>
  </form>
  <script src="settings.js"></script>
</body>
</html>
```

- [ ] **Step 5: Create settings.css**

```css
body {
  font-family: Arial, sans-serif;
  padding: 20px;
  min-width: 400px;
}

.form-group {
  margin-bottom: 15px;
}

label {
  display: block;
  margin-bottom: 5px;
  font-weight: bold;
}

input[type="text"],
input[type="password"],
input[type="number"],
select {
  width: 100%;
  padding: 8px;
  box-sizing: border-box;
}

#styleCheckboxes label {
  display: inline;
  font-weight: normal;
  margin-left: 5px;
}

button {
  padding: 10px 20px;
  background: #4285f4;
  color: white;
  border: none;
  cursor: pointer;
}

button:hover {
  background: #3367d6;
}

#status {
  margin-left: 10px;
  color: green;
}
```

- [ ] **Step 6: Run tests to verify they pass**

- [ ] **Step 7: Commit**

```bash
git add settings.html settings.css settings.js tests/settings.test.js
git commit -m "feat: add settings page for API key, voice, and style configuration"
```

---

### Task 3: Background Script (API calls and audio generation)

**Files:**
- Create: `background.js`
- Test: `tests/background.test.js`

- [ ] **Step 1: Write failing test for TTS API call**

```javascript
// tests/background.test.js
test('synthesizes text to audio', async () => {
  // Mock chrome.storage.local.get to return test API key
  // Mock fetch to return base64 audio data
  const audioData = await synthesizeText('你好世界', 'default_zh', []);
  assertNotNull(audioData);
  assertTrue(audioData.startsWith('data:audio/wav;base64,'));
});
```

- [ ] **Step 2: Run test to verify it fails**

- [ ] **Step 3: Implement background.js**

```javascript
// background.js

/**
 * Synthesizes text to audio using Xiaomi Mimo v2-tts API
 * @param {string} text - Text to synthesize
 * @param {string} voice - Voice ID (default: default_zh)
 * @param {string[]} styles - Array of style names
 * @returns {Promise<string>} - Base64 encoded audio URL
 */
async function synthesizeText(text, voice = 'default_zh', styles = []) {
  const settings = await chrome.storage.local.get(['apiKey', 'chunkSize']);

  if (!settings.apiKey) {
    throw new Error('API key not configured. Please set it in settings.');
  }

  const styleHeader = styles.length > 0
    ? `<style>${styles.join(',')}</style>`
    : '';

  const response = await fetch('https://api.xiaomimimo.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${settings.apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: 'mimo-v2-tts',
      messages: [
        {
          role: 'assistant',
          content: `${styleHeader}${text}`
        }
      ],
      audio: {
        format: 'wav',
        voice: voice
      }
    })
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`TTS API error: ${response.status} - ${error}`);
  }

  const data = await response.json();
  const audioBase64 = data.choices[0].message.audio.data;
  return `data:audio/wav;base64,${audioBase64}`;
}

/**
 * Splits text into chunks of specified size
 * @param {string} text - Text to split
 * @param {number} chunkSize - Maximum chunk size
 * @returns {string[]} - Array of text chunks
 */
function splitTextIntoChunks(text, chunkSize = 100) {
  // Simple chunking by character count
  // TODO: Improve to break at sentence boundaries
  const chunks = [];
  for (let i = 0; i < text.length; i += chunkSize) {
    chunks.push(text.substring(i, i + chunkSize));
  }
  return chunks;
}

// Message handler for TTS requests
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'SYNTHESIZE') {
    synthesizeText(message.text, message.voice, message.styles)
      .then(audioUrl => sendResponse({ success: true, audioUrl }))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true; // Keep message channel open for async response
  }

  if (message.type === 'GET_SETTINGS') {
    chrome.storage.local.get(['apiKey', 'voice', 'styles', 'chunkSize'])
      .then(settings => sendResponse(settings));
    return true;
  }

  if (message.type === 'SPLIT_TEXT') {
    const chunks = splitTextIntoChunks(message.text, message.chunkSize);
    sendResponse({ chunks });
  }
});
```

- [ ] **Step 4: Run tests to verify they pass**

- [ ] **Step 5: Commit**

```bash
git add background.js tests/background.test.js
git commit -m "feat: implement TTS API integration in background script"
```

---

### Task 4: Content Script (text selection)

**Files:**
- Create: `content.js`

- [ ] **Step 1: Write content script to detect selected text**

```javascript
// content.js

// Listen for text selection
document.addEventListener('mouseup', () => {
  const selectedText = window.getSelection().toString().trim();

  if (selectedText.length > 0) {
    // Notify background script that text is selected
    chrome.runtime.sendMessage({
      type: 'TEXT_SELECTED',
      text: selectedText
    });
  }
});

// Listen for messages from background
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'PLAY_AUDIO') {
    playAudio(message.audioUrl);
  }
});

function playAudio(audioUrl) {
  // Create and play audio element
  const audio = new Audio(audioUrl);
  audio.play();

  // Notify popup about playback state
  audio.addEventListener('ended', () => {
    chrome.runtime.sendMessage({ type: 'AUDIO_ENDED' });
  });

  audio.addEventListener('error', (e) => {
    chrome.runtime.sendMessage({
      type: 'AUDIO_ERROR',
      error: e.message
    });
  });

  // Store reference for pause/resume
  window.currentAudio = audio;
}
```

- [ ] **Step 2: Commit**

```bash
git add content.js
git commit -m "feat: add content script for text selection"
```

---

### Task 5: Popup UI (playback controls)

**Files:**
- Create: `popup.html`
- Create: `popup.css`
- Create: `popup.js`

- [ ] **Step 1: Write popup UI and logic**

```html
<!-- popup.html -->
<!DOCTYPE html>
<html>
<head>
  <link rel="stylesheet" href="popup.css">
</head>
<body>
  <div class="popup-container">
    <h2>ReadIt2Me</h2>

    <div id="status" class="status"></div>

    <div id="selectedText" class="selected-text"></div>

    <div class="controls">
      <button id="playBtn" disabled>Play</button>
      <button id="pauseBtn" disabled>Pause</button>
      <button id="stopBtn" disabled>Stop</button>
    </div>

    <div class="progress">
      <span id="progressText">0 / 0</span>
      <div id="progressBar" class="progress-bar">
        <div id="progressFill"></div>
      </div>
    </div>

    <div class="options">
      <label>
        Voice:
        <select id="voiceSelect">
          <option value="default_zh">Default Chinese</option>
        </select>
      </label>

      <div id="styleOptions" class="style-options"></div>
    </div>

    <a href="settings.html" target="_blank">Settings</a>
  </div>
  <script src="popup.js"></script>
</body>
</html>
```

```css
/* popup.css */
body {
  font-family: Arial, sans-serif;
  min-width: 300px;
  padding: 10px;
}

.popup-container h2 {
  margin-top: 0;
}

.status {
  padding: 5px;
  margin-bottom: 10px;
  border-radius: 4px;
}

.status.ready { background: #e8f5e9; }
.status.playing { background: #e3f2fd; }
.status.error { background: #ffebee; color: #c62828; }

.selected-text {
  max-height: 100px;
  overflow-y: auto;
  padding: 8px;
  background: #f5f5f5;
  border-radius: 4px;
  margin-bottom: 10px;
  font-size: 12px;
  white-space: pre-wrap;
}

.controls {
  display: flex;
  gap: 5px;
  margin-bottom: 10px;
}

.controls button {
  flex: 1;
  padding: 8px;
  border: none;
  border-radius: 4px;
  cursor: pointer;
}

#playBtn { background: #4caf50; color: white; }
#pauseBtn { background: #ff9800; color: white; }
#stopBtn { background: #f44336; color: white; }
#playBtn:disabled, #pauseBtn:disabled, #stopBtn:disabled {
  background: #ccc;
  cursor: not-allowed;
}

.progress {
  margin-bottom: 10px;
  font-size: 12px;
}

.progress-bar {
  height: 4px;
  background: #e0e0e0;
  border-radius: 2px;
  overflow: hidden;
}

#progressFill {
  height: 100%;
  background: #4285f4;
  width: 0%;
  transition: width 0.2s;
}

.options {
  font-size: 12px;
}

.style-options {
  margin-top: 5px;
}

.style-options label {
  margin-right: 10px;
}
```

```javascript
// popup.js

let audioQueue = [];
let currentIndex = 0;
let isPaused = false;
let currentAudio = null;

const playBtn = document.getElementById('playBtn');
const pauseBtn = document.getElementById('pauseBtn');
const stopBtn = document.getElementById('stopBtn');
const statusEl = document.getElementById('status');
const selectedTextEl = document.getElementById('selectedText');
const progressText = document.getElementById('progressText');
const progressFill = document.getElementById('progressFill');

// Initialize
document.addEventListener('DOMContentLoaded', async () => {
  const settings = await loadSettings();
  populateVoiceSelect(settings.voice);
  populateStyleOptions(settings.styles);

  // Listen for messages from content script
  chrome.runtime.onMessage.addListener((message) => {
    if (message.type === 'TEXT_SELECTED') {
      handleTextSelected(message.text);
    }
    if (message.type === 'AUDIO_ENDED') {
      playNext();
    }
    if (message.type === 'AUDIO_ERROR') {
      showError(message.error);
    }
  });

  // Get currently selected text from active tab
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  chrome.tabs.sendMessage(tab.id, { type: 'GET_SELECTED_TEXT' });
});

function loadSettings() {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ type: 'GET_SETTINGS' }, resolve);
  });
}

function populateVoiceSelect(defaultVoice) {
  const select = document.getElementById('voiceSelect');
  // In production, this would be populated from available voices
  select.value = defaultVoice || 'default_zh';
}

function populateStyleOptions(selectedStyles) {
  const container = document.getElementById('styleOptions');
  const availableStyles = ['台湾腔', '变快', '变慢', '活泼', '温柔'];

  container.innerHTML = availableStyles.map(style => `
    <label>
      <input type="checkbox" value="${style}"
        ${selectedStyles.includes(style) ? 'checked' : ''}>
      ${style}
    </label>
  `).join('');
}

function handleTextSelected(text) {
  selectedTextEl.textContent = text;
  statusEl.textContent = 'Ready to play';
  statusEl.className = 'status ready';
  playBtn.disabled = false;
}

async function handlePlay() {
  const text = selectedTextEl.textContent;
  if (!text) return;

  const settings = await loadSettings();
  const selectedStyles = [...document.querySelectorAll('#styleOptions input:checked')]
    .map(cb => cb.value);
  const voice = document.getElementById('voiceSelect').value;

  // Split text into chunks
  const chunks = splitText(text, settings.chunkSize || 100);
  audioQueue = [];
  currentIndex = 0;
  isPaused = false;

  statusEl.textContent = 'Synthesizing...';
  statusEl.className = 'status';

  // Synthesize each chunk
  for (let i = 0; i < chunks.length; i++) {
    try {
      const audioUrl = await synthesize(chunks[i], voice, selectedStyles);
      audioQueue.push(audioUrl);
      statusEl.textContent = `Synthesizing ${i + 1}/${chunks.length}...`;
    } catch (error) {
      showError(`Failed to synthesize chunk ${i + 1}: ${error.message}`);
      return;
    }
  }

  // Start playing
  statusEl.textContent = 'Playing';
  statusEl.className = 'status playing';
  updateProgress();
  playBtn.disabled = true;
  pauseBtn.disabled = false;
  stopBtn.disabled = false;

  playCurrent();
}

function synthesize(text, voice, styles) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(
      { type: 'SYNTHESIZE', text, voice, styles },
      (response) => {
        if (response.success) {
          resolve(response.audioUrl);
        } else {
          reject(new Error(response.error));
        }
      }
    );
  });
}

function splitText(text, chunkSize) {
  const chunks = [];
  for (let i = 0; i < text.length; i += chunkSize) {
    chunks.push(text.substring(i, i + chunkSize));
  }
  return chunks;
}

function playCurrent() {
  if (currentIndex >= audioQueue.length) {
    handlePlaybackComplete();
    return;
  }

  currentAudio = new Audio(audioQueue[currentIndex]);
  currentAudio.addEventListener('ended', () => {
    if (!isPaused) {
      currentIndex++;
      updateProgress();
      playCurrent();
    }
  });
  currentAudio.addEventListener('error', (e) => {
    showError(`Playback error: ${e.message}`);
  });

  currentAudio.play();
}

function playNext() {
  currentIndex++;
  updateProgress();
  if (currentIndex < audioQueue.length) {
    playCurrent();
  } else {
    handlePlaybackComplete();
  }
}

function handlePause() {
  if (currentAudio) {
    currentAudio.pause();
    isPaused = true;
    pauseBtn.textContent = 'Resume';
  }
}

function handleResume() {
  if (currentAudio) {
    currentAudio.play();
    isPaused = false;
    pauseBtn.textContent = 'Pause';
  }
}

function handleStop() {
  if (currentAudio) {
    currentAudio.pause();
    currentAudio = null;
  }
  audioQueue = [];
  currentIndex = 0;
  isPaused = false;

  playBtn.disabled = false;
  pauseBtn.disabled = true;
  stopBtn.disabled = true;
  pauseBtn.textContent = 'Pause';

  statusEl.textContent = 'Stopped';
  statusEl.className = 'status';
  updateProgress();
}

function handlePlaybackComplete() {
  statusEl.textContent = 'Complete';
  statusEl.className = 'status ready';
  playBtn.disabled = false;
  pauseBtn.disabled = true;
  stopBtn.disabled = true;
  currentIndex = 0;
  audioQueue = [];
}

function updateProgress() {
  progressText.textContent = `${currentIndex} / ${audioQueue.length}`;
  const percent = audioQueue.length > 0
    ? (currentIndex / audioQueue.length) * 100
    : 0;
  progressFill.style.width = `${percent}%`;
}

function showError(message) {
  statusEl.textContent = message;
  statusEl.className = 'status error';
  console.error('ReadIt2Me error:', message);
}

// Button event listeners
playBtn.addEventListener('click', handlePlay);
pauseBtn.addEventListener('click', () => {
  if (isPaused) {
    handleResume();
  } else {
    handlePause();
  }
});
stopBtn.addEventListener('click', handleStop);
```

- [ ] **Step 2: Commit**

```bash
git add popup.html popup.css popup.js
git commit -m "feat: implement popup UI with playback controls"
```

---

### Task 6: Audio Queue Manager (sequential playback)

**Files:**
- Modify: `popup.js` (extract audio queue logic)
- Create: `audioQueue.js`
- Create: `tests/audioQueue.test.js`

- [ ] **Step 1: Write failing test for audio queue**

```javascript
// tests/audioQueue.test.js
test('queues multiple audio URLs', () => {
  const queue = new AudioQueue();
  queue.enqueue('url1');
  queue.enqueue('url2');
  assertEquals(queue.length(), 2);
});

test('plays sequentially', () => {
  const queue = new AudioQueue();
  let playOrder = [];

  // Mock Audio to track play order
  const originalAudio = window.Audio;
  window.Audio = function(url) {
    return {
      play: () => { playOrder.push(url); },
      pause: () => {},
      addEventListener: (event, handler) => {
        if (event === 'ended') {
          // Store handler to call later
          this._endedHandler = handler;
        }
      }
    };
  };

  queue.enqueue('url1');
  queue.enqueue('url2');
  queue.play();

  assertEquals(playOrder[0], 'url1');
  // Simulate ended event
  queue.currentAudio._endedHandler();

  window.Audio = originalAudio;
});

test('pause and resume', () => {
  const queue = new AudioQueue();
  queue.enqueue('url1');
  queue.play();
  queue.pause();
  assertTrue(queue.isPaused);
  queue.resume();
  assertFalse(queue.isPaused);
});
```

- [ ] **Step 2: Run tests to verify they fail**

- [ ] **Step 3: Implement audio queue module**

```javascript
// audioQueue.js

class AudioQueue {
  constructor() {
    this.queue = [];
    this.currentIndex = 0;
    this.isPaused = false;
    this.currentAudio = null;
    this.onProgress = null;
    this.onComplete = null;
    this.onError = null;
  }

  enqueue(audioUrl) {
    this.queue.push(audioUrl);
  }

  clear() {
    this.queue = [];
    this.currentIndex = 0;
    this.isPaused = false;
    if (this.currentAudio) {
      this.currentAudio.pause();
      this.currentAudio = null;
    }
  }

  play() {
    if (this.queue.length === 0) return;

    this.isPaused = false;
    this.playCurrent();
  }

  pause() {
    this.isPaused = true;
    if (this.currentAudio) {
      this.currentAudio.pause();
    }
  }

  resume() {
    this.isPaused = false;
    if (this.currentAudio) {
      this.currentAudio.play();
    }
  }

  stop() {
    this.clear();
    this.notifyProgress();
  }

  get length() {
    return this.queue.length;
  }

  get current() {
    return this.currentIndex;
  }

  playCurrent() {
    if (this.currentIndex >= this.queue.length) {
      this.onComplete?.();
      return;
    }

    const url = this.queue[this.currentIndex];
    this.currentAudio = new Audio(url);

    this.currentAudio.addEventListener('ended', () => {
      if (!this.isPaused) {
        this.currentIndex++;
        this.notifyProgress();
        this.playCurrent();
      }
    });

    this.currentAudio.addEventListener('error', (e) => {
      this.onError?.(e.message || 'Playback error');
    });

    this.currentAudio.play();
  }

  notifyProgress() {
    this.onProgress?.(this.currentIndex, this.queue.length);
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

- [ ] **Step 5: Update popup.js to use AudioQueue**

```javascript
// In popup.js, replace manual audio queue management with:
const audioQueue = new AudioQueue();
audioQueue.onProgress = (current, total) => {
  progressText.textContent = `${current} / ${total}`;
  const percent = total > 0 ? (current / total) * 100 : 0;
  progressFill.style.width = `${percent}%`;
};
audioQueue.onComplete = () => {
  statusEl.textContent = 'Complete';
  statusEl.className = 'status ready';
  playBtn.disabled = false;
  pauseBtn.disabled = true;
  stopBtn.disabled = true;
};
audioQueue.onError = (error) => {
  showError(error);
};
```

- [ ] **Step 6: Commit**

```bash
git add audioQueue.js tests/audioQueue.test.js popup.js
git commit -m "refactor: extract audio queue into dedicated module"
```

---

### Task 7: Integration Testing

**Files:**
- Create: `tests/integration.test.js`

- [ ] **Step 1: Write integration test**

```javascript
// tests/integration.test.js
test('full flow: select text -> synthesize -> play', async () => {
  // 1. Mock settings with API key
  // 2. Mock fetch to return audio data
  // 3. Simulate text selection
  // 4. Verify audio plays
});
```

- [ ] **Step 2: Run integration tests**

- [ ] **Step 3: Commit**

---

## Pre-Integration Checklist

Before testing the full extension:

- [ ] All files created and no syntax errors
- [ ] Extension loads in Chrome without errors
- [ ] Settings page saves/loads correctly
- [ ] API calls succeed with valid API key
- [ ] Audio plays correctly
- [ ] Pause/resume works
- [ ] Sequential playback works
- [ ] Error handling works for invalid API key
- [ ] Multiple style selection works

---

## Notes

1. **Style Multi-Select:** The Xiaomi Mimo API accepts comma-separated styles in the `<style>` tag. Example: `<style>台湾腔,变快</style>你好</style>`

2. **Chunk Size:** Default 100 characters per request. This balances API limits with user experience. Users can adjust in settings.

3. **Audio Format:** API returns WAV format, which Chrome's Audio element supports natively.

4. **API Key Security:** API key is stored in `chrome.storage.local`, which is only accessible by the extension. Not synced across devices.

5. **Manifest V3:** Using Manifest V3 with service worker (background.js) instead of persistent background page.
