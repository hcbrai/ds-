importScripts('../shared/memory.js', '../shared/storage.js');

chrome.runtime.onInstalled.addListener(function () {
  const key = DSM.storage.KEYS.settings;
  chrome.storage.local.get(key, function (data) {
    if (!data[key]) {
      const payload = {};
      payload[key] = DSM.storage.DEFAULT_SETTINGS;
      chrome.storage.local.set(payload);
    }
  });
});

chrome.runtime.onMessage.addListener(function (message, sender, sendResponse) {
  if (message && message.type === 'DSM_OPEN_OPTIONS') {
    chrome.runtime.openOptionsPage();
    sendResponse({ ok: true });
  }
});
