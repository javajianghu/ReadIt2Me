// settings.js
const DEFAULT_SETTINGS = {
  apiKey: '',
  voice: 'mimo_default',
  styles: [],
  chunkSize: 100,
  model: 'mimo-v2.5-tts'
};

async function loadSettings() {
  const result = await chrome.storage.local.get(DEFAULT_SETTINGS);
  return result;
}

async function saveSettings(settings) {
  await chrome.storage.local.set(settings);
}

// Populate form from stored settings
async function initializeSettingsForm() {
  const settings = await loadSettings();
  document.getElementById('apiKey').value = settings.apiKey;
  document.getElementById('voice').value = settings.voice;
  document.getElementById('chunkSize').value = settings.chunkSize;
  document.getElementById('model').value = settings.model;

  // Style checkboxes - predefined list of available styles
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
  const styleContainer = document.getElementById('styleCheckboxes');
  availableStyles.forEach(style => {
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.value = style;
    checkbox.id = `style-${style}`;
    if (settings.styles.includes(style)) checkbox.checked = true;

    const label = document.createElement('label');
    label.htmlFor = `style-${style}`;
    label.textContent = style;

    styleContainer.appendChild(checkbox);
    styleContainer.appendChild(label);
    styleContainer.appendChild(document.createElement('br'));
  });
}

// Save on form submit
document.addEventListener('DOMContentLoaded', () => {
  initializeSettingsForm();
  document.getElementById('settingsForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const styles = [...document.querySelectorAll('#styleCheckboxes input:checked')]
      .map(cb => cb.value);
    await saveSettings({
      apiKey: document.getElementById('apiKey').value,
      voice: document.getElementById('voice').value,
      chunkSize: parseInt(document.getElementById('chunkSize').value, 10),
      model: document.getElementById('model').value,
      styles
    });
    document.getElementById('status').textContent = '设置已保存！';
  });
});
