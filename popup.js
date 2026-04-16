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
  chrome.tabs.sendMessage(tab.id, { type: 'GET_SELECTED_TEXT' }, (response) => {
    if (response && response.text) {
      handleTextSelected(response.text);
    }
  });
});

function loadSettings() {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage({ type: 'GET_SETTINGS' }, resolve);
  });
}

function populateVoiceSelect(defaultVoice) {
  const select = document.getElementById('voiceSelect');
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
    showError(`Playback error: ${e.message || 'Unknown error'}`);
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
