// background.js

/**
 * Synthesizes text to audio using Xiaomi Mimo v2-tts API
 * @param {string} text - Text to synthesize
 * @param {string} voice - Voice ID (default: default_zh)
 * @param {string[]} styles - Array of style names
 * @returns {Promise<string>} - Base64 encoded audio URL
 */
async function synthesizeText(text, voice = 'default_zh', styles = []) {
  const settings = await chrome.storage.local.get(['apiKey', 'chunkSize', 'model']);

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
      model: settings.model || 'mimo-v2.5-tts',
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
    chrome.storage.local.get(['apiKey', 'voice', 'styles', 'chunkSize', 'model'])
      .then(settings => sendResponse(settings));
    return true;
  }

  if (message.type === 'SPLIT_TEXT') {
    const chunks = splitTextIntoChunks(message.text, message.chunkSize);
    sendResponse({ chunks });
  }

  if (message.type === 'GET_HISTORY') {
    chrome.storage.local.get(['history']).then(data => {
      sendResponse({ history: data.history || [] });
    });
    return true;
  }

  if (message.type === 'ADD_TO_HISTORY') {
    const { text, audioUrl } = message;
    const item = {
      id: `h_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      text,
      audioUrl,
      timestamp: Date.now(),
      title: text.substring(0, 50) + (text.length > 50 ? '...' : '')
    };
    chrome.storage.local.get(['history']).then(data => {
      const history = data.history || [];
      history.unshift(item);
      while (history.length > 20) {
        history.pop();
      }
      return chrome.storage.local.set({ history });
    }).then(() => {
      sendResponse({ success: true, item });
    }).catch(error => {
      sendResponse({ success: false, error: error.message });
    });
    return true;
  }

  if (message.type === 'DELETE_HISTORY_ITEM') {
    chrome.storage.local.get(['history']).then(data => {
      const history = (data.history || []).filter(item => item.id !== message.id);
      return chrome.storage.local.set({ history });
    }).then(() => sendResponse({ success: true }));
    return true;
  }

  if (message.type === 'CLEAR_HISTORY') {
    chrome.storage.local.set({ history: [] }).then(() => sendResponse({ success: true }));
    return true;
  }

  if (message.type === 'MERGE_HISTORY_AUDIO') {
    chrome.storage.local.get(['history']).then(data => {
      const history = data.history || [];
      return mergeAudioItems(history, message.ids);
    }).then(result => sendResponse({ success: true, ...result }))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true;
  }

  if (message.type === 'MERGE_CHUNKS') {
    const { chunks } = message; // Array of { text, audioUrl }
    if (!chunks || chunks.length === 0) {
      sendResponse({ success: false, error: 'No chunks to merge' });
      return true;
    }
    if (chunks.length === 1) {
      sendResponse({ success: true, audioUrl: chunks[0].audioUrl });
      return true;
    }
    try {
      const dataArrays = chunks.map(chunk => parseWav(chunk.audioUrl).data);
      const firstWav = parseWav(chunks[0].audioUrl);
      const totalDataSize = dataArrays.reduce((sum, data) => sum + data.byteLength, 0);
      const mergedWav = createWavFile(firstWav.format, totalDataSize, dataArrays);
      const mergedBase64 = arrayBufferToBase64(mergedWav);
      const mergedAudioUrl = `data:audio/wav;base64,${mergedBase64}`;
      sendResponse({ success: true, audioUrl: mergedAudioUrl });
    } catch (error) {
      sendResponse({ success: false, error: error.message });
    }
    return true;
  }
});

// WAV merge helper functions
function parseWav(dataUrl) {
  const base64 = dataUrl.split(',')[1];
  const binaryString = atob(base64);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }

  const audioFormat = bytes[20] | (bytes[21] << 8);
  const channels = bytes[22] | (bytes[23] << 8);
  const sampleRate = bytes[24] | (bytes[25] << 8) | (bytes[26] << 16) | (bytes[27] << 24);
  const bitsPerSample = bytes[34] | (bytes[35] << 8);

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

  writeString(view, 0, 'RIFF');
  view.setUint32(4, fileSize, true);
  writeString(view, 8, 'WAVE');
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, format.audioFormat || 1, true);
  view.setUint16(22, format.channels, true);
  view.setUint32(24, format.sampleRate, true);
  view.setUint32(28, format.sampleRate * format.channels * format.bitsPerSample / 8, true);
  view.setUint16(32, format.channels * format.bitsPerSample / 8, true);
  view.setUint16(34, format.bitsPerSample, true);
  writeString(view, 36, 'data');
  view.setUint32(40, totalDataSize, true);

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

async function mergeAudioItems(history, ids) {
  if (ids.length < 2) {
    throw new Error('请至少选择2条记录进行合并');
  }

  const items = ids.map(id => history.find(h => h.id === id)).filter(Boolean);
  if (items.length < 2) {
    throw new Error('未找到足够的有效记录');
  }

  const firstWav = parseWav(items[0].audioUrl);

  for (let i = 1; i < items.length; i++) {
    const wav = parseWav(items[i].audioUrl);
    if (wav.format.sampleRate !== firstWav.format.sampleRate ||
        wav.format.channels !== firstWav.format.channels ||
        wav.format.bitsPerSample !== firstWav.format.bitsPerSample) {
      throw new Error('音频格式不一致，无法合并');
    }
  }

  const dataArrays = items.map(item => parseWav(item.audioUrl).data);
  const totalDataSize = dataArrays.reduce((sum, data) => sum + data.byteLength, 0);
  const mergedWav = createWavFile(firstWav.format, totalDataSize, dataArrays);
  const mergedBase64 = arrayBufferToBase64(mergedWav);
  const mergedAudioUrl = `data:audio/wav;base64,${mergedBase64}`;
  const combinedText = items.map(item => item.text).join('\n\n');

  return { audioUrl: mergedAudioUrl, text: combinedText };
}
