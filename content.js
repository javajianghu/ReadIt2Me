// content.js

// Listen for messages from popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'GET_SELECTED_TEXT') {
    const text = window.getSelection().toString().trim();
    sendResponse({ text });
  }
});
