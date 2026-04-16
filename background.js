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
