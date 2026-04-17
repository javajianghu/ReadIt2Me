// content.js

// Store selected text
let selectedText = '';

// Floating UI state
let floatingUI = null;
let currentAudio = null;
let isPlaying = false;
let isPaused = false;

// Create floating UI when text is selected
function createFloatingUI() {
  // Remove existing if any
  removeFloatingUI();

  // Create container
  floatingUI = document.createElement('div');
  floatingUI.id = 'readit2me-floating';
  floatingUI.innerHTML = `
    <div class="readit2me-controls">
      <button class="readit2me-btn play" id="readit2me-play">合成</button>
      <button class="readit2me-btn pause" id="readit2me-pause" style="display:none">暂停</button>
      <button class="readit2me-btn resume" id="readit2me-resume" style="display:none">继续</button>
      <button class="readit2me-btn stop" id="readit2me-stop" style="display:none">停止</button>
    </div>
    <div class="readit2me-progress" id="readit2me-progress" style="display:none">
      <div class="readit2me-progress-bar">
        <div class="readit2me-progress-fill" id="readit2me-progress-fill"></div>
      </div>
      <span class="readit2me-progress-text" id="readit2me-progress-text"></span>
    </div>
    <style>
      #readit2me-floating {
        position: fixed;
        z-index: 2147483647;
        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        border-radius: 8px;
        padding: 8px 12px;
        box-shadow: 0 4px 20px rgba(0,0,0,0.3);
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        color: white;
        user-select: none;
      }
      #readit2me-floating * {
        box-sizing: border-box;
      }
      .readit2me-controls {
        display: flex;
        gap: 6px;
      }
      .readit2me-btn {
        flex: 1;
        padding: 6px 10px;
        border: none;
        border-radius: 4px;
        cursor: pointer;
        font-size: 12px;
        font-weight: 500;
        transition: all 0.2s;
      }
      .readit2me-btn.play { background: #4caf50; color: white; }
      .readit2me-btn.pause { background: #ff9800; color: white; }
      .readit2me-btn.resume { background: #4caf50; color: white; }
      .readit2me-btn.stop { background: #f44336; color: white; }
      .readit2me-btn:hover { opacity: 0.9; transform: scale(1.02); }
      .readit2me-btn:disabled { background: #999; cursor: not-allowed; opacity: 0.7; }
      .readit2me-progress {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-top: 6px;
      }
      .readit2me-progress-bar {
        flex: 1;
        height: 3px;
        background: rgba(255,255,255,0.3);
        border-radius: 2px;
        overflow: hidden;
      }
      .readit2me-progress-fill {
        height: 100%;
        background: #4caf50;
        width: 0%;
        transition: width 0.3s;
      }
      .readit2me-progress-text {
        font-size: 10px;
        opacity: 0.9;
        min-width: 35px;
      }
    </style>
  `;

  // Position near the selection
  const selection = window.getSelection();
  let top = 0, left = 0;

  if (selection.rangeCount > 0) {
    const range = selection.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    top = rect.bottom + window.scrollY + 10;
    left = rect.left + window.scrollX;
  }

  floatingUI.style.top = `${top}px`;
  floatingUI.style.left = `${left}px`;

  document.body.appendChild(floatingUI);

  // Set up event listeners
  document.getElementById('readit2me-play').addEventListener('click', handlePlay);
  document.getElementById('readit2me-pause').addEventListener('click', handlePause);
  document.getElementById('readit2me-resume').addEventListener('click', handleResume);
  document.getElementById('readit2me-stop').addEventListener('click', handleStop);
}

function removeFloatingUI() {
  if (floatingUI) {
    floatingUI.remove();
    floatingUI = null;
  }
}

function updateProgress(current, total) {
  const progressEl = document.getElementById('readit2me-progress');
  const fillEl = document.getElementById('readit2me-progress-fill');
  const textEl = document.getElementById('readit2me-progress-text');

  if (total <= 0) {
    if (progressEl) progressEl.style.display = 'none';
    return;
  }

  if (progressEl) progressEl.style.display = 'flex';
  if (fillEl) {
    const percent = (current / total) * 100;
    fillEl.style.width = `${percent}%`;
  }
  if (textEl) {
    textEl.textContent = `${current}/${total}`;
  }
}

function showPlayButtons() {
  document.getElementById('readit2me-play').style.display = 'block';
  document.getElementById('readit2me-pause').style.display = 'none';
  document.getElementById('readit2me-resume').style.display = 'none';
  document.getElementById('readit2me-stop').style.display = 'none';
}

function showPauseButton() {
  document.getElementById('readit2me-play').style.display = 'none';
  document.getElementById('readit2me-pause').style.display = 'block';
  document.getElementById('readit2me-resume').style.display = 'none';
  document.getElementById('readit2me-stop').style.display = 'block';
}

function showResumeButton() {
  document.getElementById('readit2me-play').style.display = 'none';
  document.getElementById('readit2me-pause').style.display = 'none';
  document.getElementById('readit2me-resume').style.display = 'block';
  document.getElementById('readit2me-stop').style.display = 'block';
}

// Listen for text selection
document.addEventListener('mouseup', () => {
  const text = window.getSelection().toString().trim();

  if (text.length > 0) {
    selectedText = text;
    createFloatingUI();
    showPlayButtons();
  } else {
    // Small delay to allow clicking on the floating UI
    setTimeout(() => {
      if (floatingUI && !floatingUI.matches(':hover')) {
        const textNow = window.getSelection().toString().trim();
        if (textNow.length === 0) {
          removeFloatingUI();
        }
      }
    }, 200);
  }
});

// Also show UI when clicking outside if text was already selected
document.addEventListener('click', (e) => {
  if (selectedText && !floatingUI && e.target !== floatingUI) {
    const textNow = window.getSelection().toString().trim();
    if (textNow.length > 0) {
      createFloatingUI();
    }
  }
});

// Listen for messages from popup or background
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'GET_SELECTED_TEXT') {
    sendResponse({ text: selectedText });
  }

  if (message.type === 'PLAY_AUDIO') {
    playAudio(message.audioUrl);
  }

  if (message.type === 'UPDATE_PROGRESS') {
    updateProgress(message.current, message.total);
  }
});

function playAudio(audioUrl) {
  stopAudio();
  currentAudio = new Audio(audioUrl);

  currentAudio.addEventListener('ended', () => {
    if (!isPaused) {
      chrome.runtime.sendMessage({ type: 'AUDIO_ENDED' });
      setTimeout(() => {
        if (isPlaying && !isPaused) {
          removeFloatingUI();
        }
      }, 2000);
    }
  });

  currentAudio.addEventListener('error', (e) => {
    chrome.runtime.sendMessage({
      type: 'AUDIO_ERROR',
      error: e.message || 'Audio playback error'
    });
  });

  isPlaying = true;
  isPaused = false;
  currentAudio.play();
  showPauseButton();
}

function stopAudio() {
  if (currentAudio) {
    currentAudio.pause();
    currentAudio = null;
  }
  isPlaying = false;
  isPaused = false;
}

async function handlePlay() {
  if (!selectedText) return;

  console.log('handlePlay called, selectedText:', selectedText.substring(0, 50));

  // Get settings from storage
  const settings = await new Promise((resolve) => {
    chrome.runtime.sendMessage({ type: 'GET_SETTINGS' }, resolve);
  });

  console.log('Settings loaded:', settings);

  if (!settings.apiKey) {
    console.error('API key not configured');
    document.getElementById('readit2me-play').disabled = false;
    return;
  }

  // Get selected styles from popup if open, otherwise use defaults
  const selectedStyles = settings.styles || [];
  const voice = settings.voice || 'default_zh';

  // Disable play button
  document.getElementById('readit2me-play').disabled = true;

  try {
    // Split text into chunks
    const chunkSize = settings.chunkSize || 100;
    const chunks = [];
    for (let i = 0; i < selectedText.length; i += chunkSize) {
      chunks.push(selectedText.substring(i, i + chunkSize));
    }

    console.log('Chunks created:', chunks.length);

    // Synthesize each chunk
    const audioUrls = [];
    for (let i = 0; i < chunks.length; i++) {
      updateProgress(i, chunks.length);

      const audioUrl = await new Promise((resolve, reject) => {
        chrome.runtime.sendMessage(
          { type: 'SYNTHESIZE', text: chunks[i], voice, styles: selectedStyles },
          (response) => {
            console.log('SYNTHESIZE response:', response);
            if (response.success) {
              resolve(response.audioUrl);
            } else {
              reject(new Error(response.error));
            }
          }
        );
      });

      audioUrls.push(audioUrl);
    }

    // Play all chunks sequentially
    updateProgress(chunks.length, chunks.length);
    playSequential(audioUrls);

  } catch (error) {
    console.error('Synthesis error:', error);
    document.getElementById('readit2me-play').disabled = false;
  }
}

function playSequential(audioUrls) {
  let index = 0;

  function playNext() {
    if (index >= audioUrls.length || !isPlaying) {
      if (index >= audioUrls.length) {
        setTimeout(() => {
          if (!isPaused) {
            removeFloatingUI();
          }
        }, 2000);
      }
      return;
    }

    const audio = new Audio(audioUrls[index]);
    currentAudio = audio;

    audio.addEventListener('ended', () => {
      if (!isPaused) {
        index++;
        updateProgress(index, audioUrls.length);
        playNext();
      }
    });

    audio.addEventListener('error', () => {
      isPlaying = false;
    });

    audio.play();
    showPauseButton();
  }

  isPlaying = true;
  isPaused = false;
  playNext();
}

function handlePause() {
  if (currentAudio) {
    currentAudio.pause();
    isPaused = true;
    showResumeButton();
  }
}

function handleResume() {
  if (currentAudio && isPaused) {
    currentAudio.play();
    isPaused = false;
    showPauseButton();
  }
}

function handleStop() {
  stopAudio();
  removeFloatingUI();
  selectedText = '';
}

// Clean up on page unload
window.addEventListener('beforeunload', () => {
  removeFloatingUI();
});
