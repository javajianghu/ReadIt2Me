// popup.js

// Initialize audio queue
const audioQueue = new AudioQueue();
let isPaused = false;
let historyMode = false;
let selectedHistoryIds = new Set();
let currentHistory = [];

// Speech synthesis
let currentUtterance = null;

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
const historyActions = document.getElementById('historyActions');
const downloadSelectedBtn = document.getElementById('downloadSelectedBtn');
const mergeSelectedBtn = document.getElementById('mergeSelectedBtn');
const deleteSelectedBtn = document.getElementById('deleteSelectedBtn');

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
  const settings = await loadSettings();
  populateVoiceSelect(settings.voice);
  populateStyleOptions(settings.styles);

  // Load voices (needed for Web Speech API)
  speechSynthesis.getVoices();
  speechSynthesis.onvoiceschanged = () => {
    speechSynthesis.getVoices();
  };

  // Tab event listeners
  tabPlay.addEventListener('click', () => switchTab('play'));
  tabHistory.addEventListener('click', () => switchTab('history'));

  // History action listeners
  downloadSelectedBtn.addEventListener('click', downloadSelected);
  mergeSelectedBtn.addEventListener('click', mergeSelected);
  deleteSelectedBtn.addEventListener('click', deleteSelected);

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

  // Get currently selected text from active tab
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
    historyActions.classList.add('hidden');
    return;
  }

  historyList.innerHTML = history.map(item => `
    <div class="history-item" data-id="${item.id}">
      <input type="checkbox" class="checkbox" data-id="${item.id}"
        ${selectedHistoryIds.has(item.id) ? 'checked' : ''}>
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

  historyList.querySelectorAll('.checkbox').forEach(cb => {
    cb.addEventListener('change', (e) => {
      e.stopPropagation();
      toggleHistorySelection(cb.dataset.id, cb.checked);
    });
  });

  historyList.querySelectorAll('.history-item').forEach(item => {
    item.addEventListener('click', (e) => {
      if (e.target.classList.contains('checkbox')) return;
      const checkbox = item.querySelector('.checkbox');
      const newChecked = !checkbox.checked;
      checkbox.checked = newChecked;
      toggleHistorySelection(checkbox.dataset.id, newChecked);
    });
  });

  updateHistoryActionsVisibility();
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

function toggleHistorySelection(id, selected) {
  const item = historyList.querySelector(`.history-item[data-id="${id}"]`);
  if (selected) {
    selectedHistoryIds.add(id);
    if (item) item.classList.add('selected');
  } else {
    selectedHistoryIds.delete(id);
    if (item) item.classList.remove('selected');
  }
  updateHistoryActionsVisibility();
}

function updateHistoryActionsVisibility() {
  // Count from actual checked checkboxes in DOM as source of truth
  const domCount = historyList.querySelectorAll('.checkbox:checked').length;
  const count = domCount;

  if (count === 0) {
    historyActions.classList.add('hidden');
  } else {
    historyActions.classList.remove('hidden');
    downloadSelectedBtn.textContent = `下载选中 (${count})`;
    mergeSelectedBtn.textContent = `合并下载 (${count})`;
    deleteSelectedBtn.textContent = `删除选中 (${count})`;
  }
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
    selectedHistoryIds.delete(id);
    loadHistory();
  });
}

async function downloadSelected() {
  const checkedIds = Array.from(historyList.querySelectorAll('.checkbox:checked'))
    .map(cb => cb.dataset.id);
  for (const id of checkedIds) {
    const item = currentHistory.find(h => h.id === id);
    if (item) {
      downloadAudio(item.audioUrl, `readit2me_${Date.now()}.wav`);
      await new Promise(resolve => setTimeout(resolve, 500));
    }
  }
}

async function mergeSelected() {
  const count = historyList.querySelectorAll('.checkbox:checked').length;
  if (count < 2) {
    alert('请至少选择2条记录进行合并');
    return;
  }

  const ids = Array.from(selectedHistoryIds);
  const response = await chrome.runtime.sendMessage({
    type: 'MERGE_HISTORY_AUDIO',
    ids
  });

  if (response.success) {
    // Save merged item to history
    await chrome.runtime.sendMessage({
      type: 'ADD_TO_HISTORY',
      text: response.text,
      audioUrl: response.audioUrl
    });

    // Download the merged file
    downloadAudio(response.audioUrl, `readit2me_merged_${Date.now()}.wav`);

    // Refresh history
    loadHistory();
  } else {
    alert('合并失败：' + response.error);
  }
}

async function deleteSelected() {
  const checkedIds = Array.from(historyList.querySelectorAll('.checkbox:checked'))
    .map(cb => cb.dataset.id);
  if (!confirm(`确定要删除选中的 ${checkedIds.length} 条记录吗？`)) {
    return;
  }

  for (const id of checkedIds) {
    await chrome.runtime.sendMessage({ type: 'DELETE_HISTORY_ITEM', id });
  }
  loadHistory();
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
  const availableStyles = [
    // 语速控制
    '变快', '变慢',
    // 情绪变化
    '开心', '悲伤', '生气',
    // 角色扮演
    '孙悟空', '林黛玉',
    // 风格变化
    '悄悄话', '夹子音', '台湾腔',
    // 方言
    '东北话', '四川话', '河南话', '粤语'
  ];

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
  statusEl.textContent = '准备播放';
  statusEl.className = 'status ready';
  playBtn.disabled = false;
}

async function handlePlay() {
  const text = selectedTextEl.textContent;
  if (!text) return;

  // Stop any ongoing speech
  speechSynthesis.cancel();

  const voice = document.getElementById('voiceSelect').value;
  const selectedStyles = [...document.querySelectorAll('#styleOptions input:checked')]
    .map(cb => cb.value);

  // Map voice selection to Web Speech API voices
  const voices = speechSynthesis.getVoices();
  let selectedVoice = voices.find(v => v.lang.startsWith('zh')) || voices[0];
  if (voice === 'default_zh') {
    selectedVoice = voices.find(v => v.lang.startsWith('zh')) || voices[0];
  }

  statusEl.textContent = '正在播放';
  statusEl.className = 'status playing';
  playBtn.disabled = true;
  pauseBtn.disabled = false;
  stopBtn.disabled = false;
  isPaused = false;
  pauseBtn.textContent = '暂停';

  // Create utterance
  currentUtterance = new SpeechSynthesisUtterance(text);
  currentUtterance.voice = selectedVoice;
  currentUtterance.lang = 'zh-CN';
  currentUtterance.rate = 1.0;
  currentUtterance.pitch = 1.0;

  // Apply styles (speed adjustments)
  if (selectedStyles.includes('变快')) {
    currentUtterance.rate = 1.5;
  } else if (selectedStyles.includes('变慢')) {
    currentUtterance.rate = 0.7;
  }

  currentUtterance.onend = () => {
    handleStop();
  };

  currentUtterance.onerror = (e) => {
    showError('语音播放失败：' + e.error);
    handleStop();
  };

  speechSynthesis.speak(currentUtterance);
}

function handlePause() {
  speechSynthesis.pause();
  isPaused = true;
  pauseBtn.textContent = '继续';
}

function handleResume() {
  speechSynthesis.resume();
  isPaused = false;
  pauseBtn.textContent = '暂停';
}

function handleStop() {
  speechSynthesis.cancel();
  currentUtterance = null;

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
