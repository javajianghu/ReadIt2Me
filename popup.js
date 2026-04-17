// popup.js

// Initialize audio queue
const audioQueue = new AudioQueue();
let isPaused = false;
let historyMode = false;
let currentHistory = [];
let synthesizedChunks = []; // Store synthesized chunks with their text

// Elements
const playBtn = document.getElementById('playBtn');
const pauseBtn = document.getElementById('pauseBtn');
const stopBtn = document.getElementById('stopBtn');
const statusEl = document.getElementById('status');
const selectedTextEl = document.getElementById('selectedText');
const progressText = document.getElementById('progressText');
const progressFill = document.getElementById('progressFill');
const tabPlay = document.getElementById('tabPlay');
const tabHistory = document.getElementById('tabHistory');
const playPanel = document.getElementById('playPanel');
const historyPanel = document.getElementById('historyPanel');
const historyList = document.getElementById('historyList');
const audioListEl = document.getElementById('audioList');

// Set up audio queue callbacks
audioQueue.onProgress = (current, total) => {
  if (total === 0) {
    // 没有播放列表时隐藏进度条
    progressText.parentElement.classList.add('hidden');
    return;
  }
  progressText.parentElement.classList.remove('hidden');
  progressText.textContent = `${current} / ${total}`;
  const percent = (current / total) * 100;
  progressFill.style.width = `${percent}%`;

  // Highlight current audio item
  updateAudioListHighlight(current);
};

audioQueue.onComplete = () => {
  statusEl.textContent = '播放完成';
  statusEl.className = 'status ready';
  playBtn.disabled = false;
  pauseBtn.disabled = true;
  stopBtn.disabled = true;
  isPaused = false;
  pauseBtn.textContent = '暂停';
};

audioQueue.onError = (error) => {
  showError(error);
};

// Initialize
document.addEventListener('DOMContentLoaded', async () => {
  // Tab event listeners
  tabPlay.addEventListener('click', () => switchTab('play'));
  tabHistory.addEventListener('click', () => switchTab('history'));

  // Settings button
  document.getElementById('settingsBtn').addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
  });

  // Listen for messages from content script
  chrome.runtime.onMessage.addListener((message) => {
    if (message.type === 'TEXT_SELECTED') {
      handleTextSelected(message.text);
    }
    if (message.type === 'AUDIO_ENDED') {
      // Audio ended event is handled by AudioQueue internally
    }
    if (message.type === 'AUDIO_ERROR') {
      showError(message.error);
    }
  });

  // Get selected text from active tab
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  chrome.tabs.sendMessage(tab.id, { type: 'GET_SELECTED_TEXT' }, (response) => {
    if (response && response.text) {
      handleTextSelected(response.text);
    }
  });
});

// Tab switching
function switchTab(tab) {
  historyMode = tab === 'history';
  tabPlay.classList.toggle('active', !historyMode);
  tabHistory.classList.toggle('active', historyMode);
  playPanel.classList.toggle('hidden', historyMode);
  historyPanel.classList.toggle('hidden', !historyMode);

  if (historyMode) {
    loadHistory();
  }
}

// History functions
async function loadHistory() {
  const response = await chrome.runtime.sendMessage({ type: 'GET_HISTORY' });
  currentHistory = response.history || [];
  renderHistoryList(currentHistory);
}

function renderHistoryList(history) {
  if (history.length === 0) {
    historyList.innerHTML = '<div class="history-empty">暂无历史记录</div>';
    return;
  }

  historyList.innerHTML = history.map(item => `
    <div class="history-item" data-id="${item.id}">
      <div class="content">
        <div class="title">${escapeHtml(item.title)}</div>
        <div class="meta">${formatTime(item.timestamp)}</div>
      </div>
      <div class="actions">
        <button class="play-btn" data-id="${item.id}">播放</button>
        <button class="download-btn" data-id="${item.id}">下载</button>
        <button class="delete-btn" data-id="${item.id}">删除</button>
      </div>
    </div>
  `).join('');

  // Add event listeners
  historyList.querySelectorAll('.play-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      playHistoryItem(btn.dataset.id);
    });
  });

  historyList.querySelectorAll('.download-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      downloadHistoryItem(btn.dataset.id);
    });
  });

  historyList.querySelectorAll('.delete-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      deleteHistoryItem(btn.dataset.id);
    });
  });
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function formatTime(timestamp) {
  const date = new Date(timestamp);
  const now = new Date();
  const diff = now - date;

  if (diff < 60000) return '刚刚';
  if (diff < 3600000) return `${Math.floor(diff / 60000)}分钟前`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}小时前`;
  if (diff < 604800000) return `${Math.floor(diff / 86400000)}天前`;

  return date.toLocaleDateString('zh-CN');
}

function playHistoryItem(id) {
  const item = currentHistory.find(h => h.id === id);
  if (!item) return;

  audioQueue.clear();
  audioQueue.enqueue(item.audioUrl);
  audioQueue.play();
}

function downloadHistoryItem(id) {
  const item = currentHistory.find(h => h.id === id);
  if (!item) return;

  downloadAudio(item.audioUrl, `readit2me_${Date.now()}.wav`);
}

function deleteHistoryItem(id) {
  chrome.runtime.sendMessage({ type: 'DELETE_HISTORY_ITEM', id }, () => {
    loadHistory();
  });
}

function downloadAudio(audioUrl, filename) {
  const base64 = audioUrl.split(',')[1];
  const binaryString = atob(base64);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }

  const blob = new Blob([bytes], { type: 'audio/wav' });
  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function renderAudioList() {
  if (synthesizedChunks.length === 0) {
    audioListEl.innerHTML = '';
    return;
  }

  audioListEl.innerHTML = synthesizedChunks.map((chunk, index) => `
    <div class="audio-item" data-index="${index}">
      <span class="audio-index">${index + 1}</span>
      <div class="audio-content">
        <div class="audio-text">${escapeHtml(chunk.text)}</div>
      </div>
      <button class="audio-play-btn" data-index="${index}">播放</button>
    </div>
  `).join('');

  // Add event listeners for play buttons
  audioListEl.querySelectorAll('.audio-play-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      playAudioChunk(parseInt(btn.dataset.index));
    });
  });
}

async function mergeAudioChunks(chunks) {
  if (chunks.length === 1) {
    return chunks[0].audioUrl;
  }
  const response = await chrome.runtime.sendMessage({
    type: 'MERGE_CHUNKS',
    chunks
  });
  if (response.success) {
    return response.audioUrl;
  }
  // Fallback to first chunk if merge fails
  console.error('Failed to merge chunks:', response.error);
  return chunks[0].audioUrl;
}

function playAudioChunk(index) {
  if (index < 0 || index >= synthesizedChunks.length) return;

  audioQueue.clear();
  // Queue from current index onwards
  for (let i = index; i < synthesizedChunks.length; i++) {
    audioQueue.enqueue(synthesizedChunks[i].audioUrl);
  }
  audioQueue.play();
}

function updateAudioListHighlight(currentIndex) {
  audioListEl.querySelectorAll('.audio-item').forEach((item, i) => {
    item.classList.toggle('playing', i === currentIndex);
  });
}

function handleTextSelected(text) {
  selectedTextEl.textContent = text;
  statusEl.textContent = '准备播放';
  statusEl.className = 'status ready';
  playBtn.disabled = false;
}

async function handlePlay() {
  const text = selectedTextEl.textContent;
  if (!text) return;

  // Get settings
  const settings = await chrome.runtime.sendMessage({ type: 'GET_SETTINGS' });

  if (!settings.apiKey) {
    showError('请先在设置中配置 API Key');
    return;
  }

  statusEl.textContent = '正在合成...';
  statusEl.className = 'status playing';
  playBtn.disabled = true;
  pauseBtn.disabled = false;
  stopBtn.disabled = false;
  isPaused = false;
  pauseBtn.textContent = '暂停';

  try {
    // Get voice and styles from settings
    const voice = settings.voice || 'default_zh';
    const styles = settings.styles || [];
    const chunkSize = settings.chunkSize || 100;

    // Split text into chunks
    const chunks = [];
    for (let i = 0; i < text.length; i += chunkSize) {
      chunks.push(text.substring(i, i + chunkSize));
    }

    // Synthesize each chunk
    synthesizedChunks = [];
    for (let i = 0; i < chunks.length; i++) {
      statusEl.textContent = `正在合成 ${i + 1}/${chunks.length}...`;

      const audioUrl = await new Promise((resolve, reject) => {
        chrome.runtime.sendMessage(
          { type: 'SYNTHESIZE', text: chunks[i], voice, styles },
          (response) => {
            if (response.success) {
              resolve(response.audioUrl);
            } else {
              reject(new Error(response.error));
            }
          }
        );
      });

      synthesizedChunks.push({ text: chunks[i], audioUrl });
    }

    // Render audio list
    renderAudioList();

    // Merge all chunks into single audio before saving to history
    const mergedAudioUrl = await mergeAudioChunks(synthesizedChunks);
    const fullText = synthesizedChunks.map(c => c.text).join('');

    // Save to history with merged audio
    await chrome.runtime.sendMessage({
      type: 'ADD_TO_HISTORY',
      text: fullText,
      audioUrl: mergedAudioUrl
    });

    // Play all chunks using audio queue
    audioQueue.clear();
    for (const chunk of synthesizedChunks) {
      audioQueue.enqueue(chunk.audioUrl);
    }
    audioQueue.play();

    statusEl.textContent = '正在播放';
    statusEl.className = 'status playing';

  } catch (error) {
    showError('合成失败：' + error.message);
    handleStop();
  }
}

function handlePause() {
  audioQueue.pause();
  isPaused = true;
  pauseBtn.textContent = '继续';
}

function handleResume() {
  audioQueue.resume();
  isPaused = false;
  pauseBtn.textContent = '暂停';
}

function handleStop() {
  audioQueue.stop();

  playBtn.disabled = false;
  pauseBtn.disabled = true;
  stopBtn.disabled = true;
  pauseBtn.textContent = '暂停';
  isPaused = false;

  statusEl.textContent = '已停止';
  statusEl.className = 'status';
  // 停止时隐藏进度条（没有播放列表时不显示）
  progressText.parentElement.classList.add('hidden');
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
