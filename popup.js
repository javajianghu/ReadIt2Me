// popup.js

// Initialize audio queue
const audioQueue = new AudioQueue();
let isPlaying = false;
let historyMode = false;
let currentHistory = [];
let synthesizedChunks = [];

// Elements
const playBtn = document.getElementById('playBtn');
const playSingleBtn = document.getElementById('playSingleBtn');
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
const saveHistoryBtn = document.getElementById('saveHistoryBtn');
const downloadBtn = document.getElementById('downloadBtn');
const audioListEl = document.getElementById('audioList');

// Set up audio queue callbacks
audioQueue.onProgress = (current, total) => {
  if (total === 0) {
    progressText.parentElement.classList.add('hidden');
    return;
  }
  progressText.parentElement.classList.remove('hidden');
  progressText.textContent = `${current} / ${total}`;
  const percent = (current / total) * 100;
  progressFill.style.width = `${percent}%`;
  updateAudioListHighlight(current);
};

audioQueue.onComplete = () => {
  isPlaying = false;
  statusEl.textContent = '播放完成';
  statusEl.className = 'status ready';
  playSingleBtn.textContent = '播放';
  stopBtn && (stopBtn.disabled = true);
  audioListEl.querySelectorAll('.audio-play-btn.playing').forEach(btn => {
    btn.textContent = '播放';
    btn.classList.remove('playing');
  });
  audioListEl.querySelectorAll('.audio-item.playing').forEach(item => {
    item.classList.remove('playing');
  });
};

audioQueue.onError = (error) => {
  showError(error);
};

// Initialize
document.addEventListener('DOMContentLoaded', async () => {
  tabPlay.addEventListener('click', () => switchTab('play'));
  tabHistory.addEventListener('click', () => switchTab('history'));

  document.getElementById('settingsBtn').addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
  });

  chrome.runtime.onMessage.addListener((message) => {
    if (message.type === 'TEXT_SELECTED') {
      handleTextSelected(message.text);
    }
    if (message.type === 'AUDIO_ERROR') {
      showError(message.error);
    }
  });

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

// Audio list (current record)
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
  console.error('Failed to merge chunks:', response.error);
  return chunks[0].audioUrl;
}

// Save to history (manual button)
async function handleSaveToHistory() {
  if (synthesizedChunks.length === 0) return;

  saveHistoryBtn.disabled = true;
  saveHistoryBtn.textContent = '保存中...';

  try {
    const mergedAudioUrl = await mergeAudioChunks(synthesizedChunks);
    const fullText = synthesizedChunks.map(c => c.text).join('');

    const result = await chrome.runtime.sendMessage({
      type: 'ADD_TO_HISTORY',
      text: fullText,
      audioUrl: mergedAudioUrl
    });

    if (result && result.success) {
      statusEl.textContent = '已保存到历史记录';
      statusEl.className = 'status ready';
    } else {
      showError('保存失败：' + (result?.error || '未知错误'));
    }
  } catch (error) {
    showError('保存失败：' + error.message);
  } finally {
    saveHistoryBtn.disabled = false;
    saveHistoryBtn.textContent = '保存到历史';
  }
}

// Download current (merge chunks then download)
async function handleDownload() {
  if (synthesizedChunks.length === 0) return;

  downloadBtn.disabled = true;
  downloadBtn.textContent = '合并中...';

  try {
    const mergedAudioUrl = await mergeAudioChunks(synthesizedChunks);
    downloadAudio(mergedAudioUrl, `readit2me_${Date.now()}.wav`);
  } catch (error) {
    showError('下载失败：' + error.message);
  } finally {
    downloadBtn.disabled = false;
    downloadBtn.textContent = '下载';
  }
}

// Playback
function playAudioChunk(index) {
  if (index < 0 || index >= synthesizedChunks.length) return;

  const item = audioListEl.querySelector(`.audio-item[data-index="${index}"]`);
  const btn = item?.querySelector('.audio-play-btn');

  if (audioQueue.isPlaying && btn && btn.textContent === '停止') {
    audioQueue.stop();
    if (btn) {
      btn.textContent = '播放';
      btn.classList.remove('playing');
    }
    item?.classList.remove('playing');
  } else {
    audioQueue.clear();
    audioQueue.singlePlayMode = true;
    audioQueue.enqueue(synthesizedChunks[index].audioUrl);
    audioQueue.play();

    updateAllAudioPlayButtons('播放', index);
    if (btn) {
      btn.textContent = '停止';
      btn.classList.add('playing');
    }
    item?.classList.add('playing');
  }
}

function updateAudioListHighlight(currentIndex) {
  audioListEl.querySelectorAll('.audio-item').forEach((item, i) => {
    const btn = item.querySelector('.audio-play-btn');
    const isCurrent = i === currentIndex;
    item.classList.toggle('playing', isCurrent);
    if (btn) {
      btn.textContent = isCurrent ? '停止' : '播放';
      btn.classList.toggle('playing', isCurrent);
    }
  });
}

function handleTextSelected(text) {
  if (!selectedTextEl.textContent.trim()) {
    selectedTextEl.textContent = text;
  }
  statusEl.textContent = '准备播放';
  statusEl.className = 'status ready';
  playBtn.disabled = false;
}

async function handlePlay() {
  const text = selectedTextEl.textContent.trim();
  if (!text) {
    showError('请输入要转换为语音的文字');
    return;
  }

  const settings = await chrome.runtime.sendMessage({ type: 'GET_SETTINGS' });

  if (!settings.apiKey) {
    showError('请先在设置中配置 API Key');
    return;
  }

  statusEl.textContent = '正在合成...';
  statusEl.className = 'status playing';
  stopBtn && (stopBtn.disabled = false);
  isPlaying = false;

  try {
    const voice = settings.voice || 'mimo_default';
    const styles = settings.styles || [];
    const chunkSize = settings.chunkSize || 100;

    const chunks = [];
    for (let i = 0; i < text.length; i += chunkSize) {
      chunks.push(text.substring(i, i + chunkSize));
    }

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

    renderAudioList();
    saveHistoryBtn.disabled = false;
    downloadBtn.disabled = false;

    // Play all chunks using audio queue
    audioQueue.clear();
    for (const chunk of synthesizedChunks) {
      audioQueue.enqueue(chunk.audioUrl);
    }
    audioQueue.play();

    isPlaying = true;
    playSingleBtn.textContent = '停止';
    statusEl.textContent = '正在播放';
    statusEl.className = 'status playing';

  } catch (error) {
    showError('合成失败：' + error.message);
    handleStop();
  }
}

function handlePlaySingle() {
  if (isPlaying) {
    handleStop();
  } else {
    if (synthesizedChunks.length === 0) return;

    audioQueue.clear();
    for (const chunk of synthesizedChunks) {
      audioQueue.enqueue(chunk.audioUrl);
    }
    audioQueue.play();

    isPlaying = true;
    playSingleBtn.textContent = '停止';
    statusEl.textContent = '正在播放';
    statusEl.className = 'status playing';
    updateAllAudioPlayButtons('播放');
    const firstItem = audioListEl.querySelector('.audio-item[data-index="0"]');
    if (firstItem) {
      const btn = firstItem.querySelector('.audio-play-btn');
      if (btn) {
        btn.textContent = '停止';
        btn.classList.add('playing');
      }
      firstItem.classList.add('playing');
    }
  }
}

function updateAllAudioPlayButtons(text, excludeIndex = -1) {
  audioListEl.querySelectorAll('.audio-play-btn').forEach(btn => {
    const btnIndex = parseInt(btn.dataset.index);
    if (btnIndex !== excludeIndex) {
      btn.textContent = text;
      btn.classList.remove('playing');
    }
  });
}

function handleStop() {
  audioQueue.stop();
  playSingleBtn.textContent = '播放';
  stopBtn && (stopBtn.disabled = true);
  isPlaying = false;

  statusEl.textContent = '已停止';
  statusEl.className = 'status';
  progressText.parentElement.classList.add('hidden');
  audioListEl.querySelectorAll('.audio-play-btn.playing').forEach(btn => {
    btn.textContent = '播放';
    btn.classList.remove('playing');
  });
  audioListEl.querySelectorAll('.audio-item.playing').forEach(item => {
    item.classList.remove('playing');
  });
}

function showError(message) {
  statusEl.textContent = message;
  statusEl.className = 'status error';
  console.error('ReadIt2Me error:', message);
}

// Button event listeners
playBtn.addEventListener('click', handlePlay);
playSingleBtn.addEventListener('click', handlePlaySingle);
if (stopBtn) {
  stopBtn.addEventListener('click', handleStop);
}
saveHistoryBtn.addEventListener('click', handleSaveToHistory);
downloadBtn.addEventListener('click', handleDownload);
