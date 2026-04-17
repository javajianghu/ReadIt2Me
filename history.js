// history.js - History management module

const MAX_HISTORY_ITEMS = 20;

/**
 * @typedef {Object} HistoryItem
 * @property {string} id - Unique identifier
 * @property {string} text - Original text content
 * @property {string} audioUrl - Full base64 data URL
 * @property {number} timestamp - Unix timestamp in ms
 * @property {string} title - First 50 chars of text
 */

/**
 * Add a new item to history
 * @param {string} text - Original text
 * @param {string} audioUrl - Audio data URL
 * @returns {Promise<HistoryItem>}
 */
export async function addToHistory(text, audioUrl) {
  const item = {
    id: `h_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    text,
    audioUrl,
    timestamp: Date.now(),
    title: text.substring(0, 50) + (text.length > 50 ? '...' : '')
  };

  const data = await chrome.storage.local.get(['history']);
  const history = data.history || [];

  history.unshift(item);

  // Enforce limits - remove oldest items first
  while (history.length > MAX_HISTORY_ITEMS) {
    history.pop();
  }

  await chrome.storage.local.set({ history });
  return item;
}

/**
 * Get all history items
 * @returns {Promise<HistoryItem[]>}
 */
export async function getHistory() {
  const data = await chrome.storage.local.get(['history']);
  return data.history || [];
}

/**
 * Delete a history item by ID
 * @param {string} id - Item ID
 */
export async function deleteHistoryItem(id) {
  const data = await chrome.storage.local.get(['history']);
  const history = data.history || [];
  const filtered = history.filter(item => item.id !== id);
  await chrome.storage.local.set({ history: filtered });
}

/**
 * Clear all history
 */
export async function clearHistory() {
  await chrome.storage.local.set({ history: [] });
}

/**
 * Download a single audio file
 * @param {string} audioUrl - Audio data URL
 * @param {string} filename - Filename for download
 */
export function downloadAudio(audioUrl, filename = 'readit2me.wav') {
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

/**
 * Merge multiple audio items into a single WAV file
 * @param {HistoryItem[]} history - Full history array
 * @param {string[]} ids - IDs of items to merge
 * @returns {Promise<{audioUrl: string, text: string}>}
 */
export async function mergeAudioItems(history, ids) {
  if (ids.length < 2) {
    throw new Error('请至少选择2条记录进行合并');
  }

  const items = ids.map(id => history.find(h => h.id === id)).filter(Boolean);
  if (items.length < 2) {
    throw new Error('未找到足够的有效记录');
  }

  // Parse first WAV to get format
  const firstWav = parseWav(items[0].audioUrl);

  // Verify all WAVs have same format
  for (let i = 1; i < items.length; i++) {
    const wav = parseWav(items[i].audioUrl);
    if (wav.format.sampleRate !== firstWav.format.sampleRate ||
        wav.format.channels !== firstWav.format.channels ||
        wav.format.bitsPerSample !== firstWav.format.bitsPerSample) {
      throw new Error('音频格式不一致，无法合并');
    }
  }

  // Parse all WAVs and collect data
  const dataArrays = items.map(item => parseWav(item.audioUrl).data);
  const totalDataSize = dataArrays.reduce((sum, data) => sum + data.byteLength, 0);

  // Create merged WAV
  const mergedWav = createWavFile(firstWav.format, totalDataSize, dataArrays);
  const mergedBase64 = arrayBufferToBase64(mergedWav);
  const mergedAudioUrl = `data:audio/wav;base64,${mergedBase64}`;

  // Create combined text
  const combinedText = items.map(item => item.text).join('\n\n');

  return { audioUrl: mergedAudioUrl, text: combinedText };
}

// WAV Parsing helpers

function parseWav(dataUrl) {
  const base64 = dataUrl.split(',')[1];
  const binaryString = atob(base64);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }

  // Parse fmt chunk (offset 20-35)
  const audioFormat = bytes[20] | (bytes[21] << 8);
  const channels = bytes[22] | (bytes[23] << 8);
  const sampleRate = bytes[24] | (bytes[25] << 8) | (bytes[26] << 16) | (bytes[27] << 24);
  const bitsPerSample = bytes[34] | (bytes[35] << 8);

  // Find data chunk
  let offset = 36;
  let dataSize = 0;
  let dataOffset = 0;
  while (offset < bytes.length - 8) {
    const chunkId = String.fromCharCode(bytes[offset], bytes[offset + 1],
      bytes[offset + 2], bytes[offset + 3]);
    const chunkSize = bytes[offset + 4] | (bytes[offset + 5] << 8) |
                      (bytes[offset + 6] << 16) | (bytes[offset + 7] << 24);
    if (chunkId === 'data') {
      dataSize = chunkSize;
      dataOffset = offset + 8;
      break;
    }
    offset += 8 + chunkSize;
  }

  return {
    format: { sampleRate, channels, bitsPerSample, audioFormat },
    data: bytes.slice(dataOffset, dataOffset + dataSize)
  };
}

function createWavFile(format, totalDataSize, dataArrays) {
  const headerSize = 44;
  const fileSize = headerSize + totalDataSize - 8;

  const buffer = new ArrayBuffer(headerSize + totalDataSize);
  const view = new DataView(buffer);

  // RIFF header
  writeString(view, 0, 'RIFF');
  view.setUint32(4, fileSize, true);
  writeString(view, 8, 'WAVE');

  // fmt chunk
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, format.audioFormat || 1, true);
  view.setUint16(22, format.channels, true);
  view.setUint32(24, format.sampleRate, true);
  view.setUint32(28, format.sampleRate * format.channels * format.bitsPerSample / 8, true);
  view.setUint16(32, format.channels * format.bitsPerSample / 8, true);
  view.setUint16(34, format.bitsPerSample, true);

  // data chunk
  writeString(view, 36, 'data');
  view.setUint32(40, totalDataSize, true);

  // Copy audio data
  let offset = 44;
  for (const data of dataArrays) {
    const uint8 = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    for (let i = 0; i < uint8.length; i++) {
      view.setUint8(offset + i, uint8[i]);
    }
    offset += data.byteLength;
  }

  return buffer;
}

function writeString(view, offset, str) {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}
