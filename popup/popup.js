'use strict';

const message = key => chrome.i18n.getMessage(key);
const locale = chrome.i18n.getUILanguage();
const number = new Intl.NumberFormat(locale);
const error = document.getElementById('error');
const settingsError = document.getElementById('settings-error');
const settingsStatus = document.getElementById('settings-status');
const settingsJson = document.getElementById('settings-json');
const resetButton = document.getElementById('reset-stats');
const exportButton = document.getElementById('export-settings');
const importButton = document.getElementById('import-settings');
const total = document.getElementById('total');
const breakdown = document.querySelectorAll('[data-counter]');
const featureInputs = document.querySelectorAll('[data-feature]');
const sidebarInputs = document.querySelectorAll('[data-sidebar-item]');
const rightSidebarInputs = document.querySelectorAll('[data-right-sidebar-item]');
const timelineInputs = document.querySelectorAll('[data-timeline-filter]');
const filterOptionInputs = document.querySelectorAll('[data-filter-option]');
const mutedWordsInput = document.getElementById('muted-words');
const mutedAccountsInput = document.getElementById('muted-accounts');
let reading = false;
let refreshQueued = false;
let resetPending = false;

document.documentElement.lang = locale;
for (const element of document.querySelectorAll('[data-i18n]')) {
  element.textContent = message(element.dataset.i18n);
}
for (const element of document.querySelectorAll('[data-i18n-label]')) {
  element.setAttribute('aria-label', message(element.dataset.i18nLabel));
}
for (const element of document.querySelectorAll('[data-i18n-placeholder]')) {
  element.setAttribute('placeholder', message(element.dataset.i18nPlaceholder));
}

const resetLabel = message('resetStatsLabel');
const resetConfirmLabel = message('resetConfirmLabel');

function showStatus(text, isError = false) {
  settingsStatus.textContent = text;
  settingsStatus.hidden = !text;
  settingsStatus.classList.toggle('error', isError);
}

function clearResetConfirm() {
  resetPending = false;
  resetButton.textContent = resetLabel;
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

function syncSettings() {
  for (const input of featureInputs) {
    input.checked = xSettings.isEnabled(input.dataset.feature);
  }
  for (const input of sidebarInputs) {
    input.checked = xSettings.isSidebarVisible(input.dataset.sidebarItem);
  }
  for (const input of rightSidebarInputs) {
    input.checked = xSettings.isRightSidebarVisible(input.dataset.rightSidebarItem);
  }
  for (const input of timelineInputs) {
    input.checked = xSettings.isTimelineFilterEnabled(input.dataset.timelineFilter);
  }
  const filters = xSettings.getFilters();
  for (const input of filterOptionInputs) {
    input.checked = filters[input.dataset.filterOption] === true;
  }
  mutedWordsInput.value = filters.mutedWords.join('\n');
  mutedAccountsInput.value = filters.mutedAccounts.join('\n');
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

async function saveSetting(input, save) {
  input.disabled = true;
  try {
    await save();
    settingsError.hidden = true;
  } catch {
    syncSettings();
    settingsError.hidden = false;
  } finally {
    input.disabled = false;
  }
}

for (const input of featureInputs) {
  input.addEventListener('change', () => {
    saveSetting(input, () => xSettings.setFeature(input.dataset.feature, input.checked));
  });
}

for (const input of sidebarInputs) {
  input.addEventListener('change', () => {
    saveSetting(input, () => xSettings.setSidebarItem(input.dataset.sidebarItem, input.checked));
  });
}

for (const input of rightSidebarInputs) {
  input.addEventListener('change', () => {
    saveSetting(input, () => xSettings.setRightSidebarItem(input.dataset.rightSidebarItem, input.checked));
  });
}

for (const input of timelineInputs) {
  input.addEventListener('change', () => {
    saveSetting(input, () => xSettings.setTimelineFilter(input.dataset.timelineFilter, input.checked));
  });
}

for (const input of filterOptionInputs) {
  input.addEventListener('change', () => {
    saveSetting(input, () => xSettings.setFilterOption(input.dataset.filterOption, input.checked));
  });
}

function parseLines(text) {
  return text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
}

mutedWordsInput.addEventListener('change', () => {
  saveSetting(mutedWordsInput, () => xSettings.setMutedWords(parseLines(mutedWordsInput.value)));
});

mutedAccountsInput.addEventListener('change', () => {
  saveSetting(mutedAccountsInput, () => xSettings.setMutedAccounts(parseLines(mutedAccountsInput.value)));
});

resetButton.addEventListener('click', async () => {
  if (!resetPending) {
    resetPending = true;
    resetButton.textContent = resetConfirmLabel;
    showStatus('');
    return;
  }
  resetButton.disabled = true;
  try {
    const result = await chrome.runtime.sendMessage({ type: 'resetStats' });
    if (!result?.ok) throw new Error('Reset failed');
    render(result.stats);
    clearResetConfirm();
    showStatus(message('resetDoneMessage'));
  } catch {
    clearResetConfirm();
    showStatus(message('settingsErrorMessage'), true);
  } finally {
    resetButton.disabled = false;
  }
});

exportButton.addEventListener('click', () => {
  clearResetConfirm();
  const text = xSettings.exportSettings();
  settingsJson.value = text;
  settingsJson.focus();
  settingsJson.select();
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).catch(() => {});
  showStatus(message('settingsExportedMessage'));
});

importButton.addEventListener('click', async () => {
  clearResetConfirm();
  importButton.disabled = true;
  try {
    await xSettings.importSettings(settingsJson.value);
    syncSettings();
    showStatus(message('settingsImportedMessage'));
  } catch {
    showStatus(message('settingsInvalidMessage'), true);
  } finally {
    importButton.disabled = false;
  }
});

chrome.storage.local.onChanged.addListener(changes => {
  if (changes.stats) refresh();
});

async function init() {
  await xSettings.load();
  xSettings.init();
  syncSettings();
  xSettings.subscribe(syncSettings);
  refresh();
}

init();
