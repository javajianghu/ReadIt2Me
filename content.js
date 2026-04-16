// content.js

// Store selected text for popup to retrieve
let selectedText = '';

// Listen for text selection
document.addEventListener('mouseup', () => {
  const text = window.getSelection().toString().trim();

  if (text.length > 0) {
    selectedText = text;
    // Notify background script that text is selected
    chrome.runtime.sendMessage({
      type: 'TEXT_SELECTED',
      text: text
    });
  }
});

// Listen for messages from popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'GET_SELECTED_TEXT') {
    sendResponse({ text: selectedText });
  }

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
      error: e.message || 'Audio playback error'
    });
  });

  // Store reference for pause/resume
  window.currentAudio = audio;
}
