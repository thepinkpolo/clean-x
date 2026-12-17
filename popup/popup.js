'use strict';

const message = key => chrome.i18n.getMessage(key);
const locale = chrome.i18n.getUILanguage();
const number = new Intl.NumberFormat(locale);
const error = document.getElementById('error');
const total = document.getElementById('total');
const breakdown = document.querySelectorAll('[data-counter]');
let reading = false;
let refreshQueued = false;

document.documentElement.lang = locale;
for (const element of document.querySelectorAll('[data-i18n]')) {
  element.textContent = message(element.dataset.i18n);
}
for (const element of document.querySelectorAll('[data-i18n-label]')) {
  element.setAttribute('aria-label', message(element.dataset.i18nLabel));
}

function render(stats) {
  const value = number.format(stats.total);
  total.textContent = value;
  total.classList.toggle('compact', value.length > 8);
  for (const element of breakdown) {
    const count = stats.totalsByType[element.dataset.counter];
    element.textContent = number.format(count);
  }
}

async function refresh() {
  refreshQueued = true;
  if (reading) return;
  reading = true;
  while (refreshQueued) {
    refreshQueued = false;
    try {
      const result = await chrome.runtime.sendMessage({ type: 'getStats' });
      if (!result?.ok) throw new Error('Storage operation failed');
      if (!refreshQueued) render(result.stats);
      error.hidden = true;
    } catch {
      error.hidden = false;
    }
  }
  reading = false;
}

chrome.storage.local.onChanged.addListener(changes => {
  if (changes.stats) refresh();
});
refresh();
