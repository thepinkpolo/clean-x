import { createCounters, hideTypes } from './counters.mjs';

const updateStats = createCounters(chrome);
const popupUrl = chrome.runtime.getURL('popup/index.html');
const timelineOrigins = new Set(['https://x.com', 'https://twitter.com']);

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== chrome.runtime.id || !message || typeof message !== 'object') return;
  const { type, counts } = message;
  const timeline = sender.frameId === 0 && timelineOrigins.has(sender.origin);
  const popup = sender.url === popupUrl;

  if (type === 'recordHides') {
    if (!timeline || !counts || typeof counts !== 'object' || Array.isArray(counts)) return;
    const entries = Object.entries(counts);
    if (!entries.length || entries.some(([key, amount]) =>
      !hideTypes.includes(key) || !Number.isSafeInteger(amount) || amount < 1
    )) return;
  } else if (!popup || (type !== 'getStats' && type !== 'resetStats')) {
    return;
  }

  const operation = type === 'recordHides'
    ? updateStats(counts)
    : type === 'resetStats'
      ? updateStats.reset()
      : updateStats();
  operation.then(
    stats => respond({ ok: true, stats }),
    () => respond({ ok: false })
  );
  return true;
});

function initialize() {
  chrome.action.setBadgeText({ text: '' }).catch(() => {});
  updateStats().catch(() => {});
}

chrome.runtime.onInstalled.addListener(initialize);
chrome.runtime.onStartup.addListener(initialize);
