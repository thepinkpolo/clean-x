'use strict';

// Versioned settings shared by the content scripts and popup.
const xSettings = (() => {
  const version = 4;
  const maxListEntries = 200;
  const maxEntryLength = 120;
  const featureDefaults = Object.freeze({
    ads: true,
    grok: true,
    profileCards: true,
    tooltips: true,
    mediaControls: true
  });
  const sidebarDefaults = Object.freeze({
    home: true,
    explore: true,
    notifications: true,
    follow: true,
    chat: true,
    calls: true,
    grok: true,
    history: true,
    creatorStudio: true,
    articles: true,
    premium: true,
    profile: true,
    more: true,
    compose: true
  });
  const rightSidebarDefaults = Object.freeze({
    trends: true,
    whoToFollow: true,
    premium: true,
    live: true,
    footer: true
  });
  const timelineDefaults = Object.freeze({
    hideReposts: false,
    hideReplies: false
  });
  const filterDefaults = Object.freeze({
    enabled: true,
    wholeWord: false,
    mutedWords: Object.freeze([]),
    mutedAccounts: Object.freeze([])
  });
  const defaults = Object.freeze({
    features: featureDefaults,
    sidebar: sidebarDefaults,
    rightSidebar: rightSidebarDefaults,
    timeline: timelineDefaults,
    filters: filterDefaults
  });
  const listeners = new Set();
  let current = normalize();
  let initialized = false;

  function section(value, fallback) {
    return value && typeof value === 'object' && !Array.isArray(value) ? value : fallback;
  }

  function normalizeList(value, fallback) {
    if (!Array.isArray(value)) return [...fallback];
    const seen = new Set();
    const result = [];
    for (const item of value) {
      if (typeof item !== 'string') continue;
      const trimmed = item.trim();
      if (!trimmed || trimmed.length > maxEntryLength) continue;
      const key = trimmed.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      result.push(trimmed);
      if (result.length >= maxListEntries) break;
    }
    return result;
  }

  function normalize(raw, base = defaults) {
    const source = section(raw, {});
    const baseFeatures = base?.features || featureDefaults;
    const baseSidebar = base?.sidebar || sidebarDefaults;
    const baseRightSidebar = base?.rightSidebar || rightSidebarDefaults;
    const baseTimeline = base?.timeline || timelineDefaults;
    const baseFilters = base?.filters || filterDefaults;
    const sourceFeatures = section(source.features, {});
    const sourceSidebar = section(source.sidebar, {});
    const sourceRightSidebar = section(source.rightSidebar, {});
    const sourceTimeline = section(source.timeline, {});
    const sourceFilters = section(source.filters, {});
    const features = {};
    for (const id of Object.keys(featureDefaults)) {
      const value = sourceFeatures[id];
      features[id] = typeof value === 'boolean' ? value : baseFeatures[id];
    }
    const sidebar = {};
    for (const id of Object.keys(sidebarDefaults)) {
      const value = sourceSidebar[id];
      sidebar[id] = typeof value === 'boolean' ? value : baseSidebar[id];
    }
    const rightSidebar = {};
    for (const id of Object.keys(rightSidebarDefaults)) {
      const value = sourceRightSidebar[id];
      rightSidebar[id] = typeof value === 'boolean' ? value : baseRightSidebar[id];
    }
    const timeline = {};
    for (const id of Object.keys(timelineDefaults)) {
      const value = sourceTimeline[id];
      timeline[id] = typeof value === 'boolean' ? value : baseTimeline[id];
    }
    const filters = {
      enabled: typeof sourceFilters.enabled === 'boolean' ? sourceFilters.enabled : baseFilters.enabled,
      wholeWord: typeof sourceFilters.wholeWord === 'boolean' ? sourceFilters.wholeWord : baseFilters.wholeWord,
      mutedWords: normalizeList(sourceFilters.mutedWords, baseFilters.mutedWords),
      mutedAccounts: normalizeList(sourceFilters.mutedAccounts, baseFilters.mutedAccounts)
    };
    return { version, features, sidebar, rightSidebar, timeline, filters };
  }

  function clone(settings = current) {
    return {
      version: settings.version,
      features: { ...settings.features },
      sidebar: { ...settings.sidebar },
      rightSidebar: { ...settings.rightSidebar },
      timeline: { ...settings.timeline },
      filters: {
        enabled: settings.filters.enabled,
        wholeWord: settings.filters.wholeWord,
        mutedWords: [...settings.filters.mutedWords],
        mutedAccounts: [...settings.filters.mutedAccounts]
      }
    };
  }

  function sameList(left, right) {
    return left.length === right.length && left.every((value, index) => value === right[index]);
  }

  function same(left, right) {
    const groupSame = (a, b) => Object.keys(a).every(id => a[id] === b[id]);
    return groupSame(left.features, right.features) &&
      groupSame(left.sidebar, right.sidebar) &&
      groupSame(left.rightSidebar, right.rightSidebar) &&
      groupSame(left.timeline, right.timeline) &&
      left.filters.enabled === right.filters.enabled &&
      left.filters.wholeWord === right.filters.wholeWord &&
      sameList(left.filters.mutedWords, right.filters.mutedWords) &&
      sameList(left.filters.mutedAccounts, right.filters.mutedAccounts);
  }

  function notify() {
    for (const listener of listeners) {
      try {
        listener(clone());
      } catch {
        // One failing listener must not stop the others.
      }
    }
  }

  async function load() {
    try {
      const stored = await chrome.storage.local.get('settings');
      current = normalize(stored.settings);
    } catch {
      current = normalize();
    }
    return clone();
  }

  function init() {
    if (initialized) return;
    initialized = true;
    chrome.storage.local.onChanged.addListener(changes => {
      if (!changes.settings) return;
      const next = normalize(changes.settings.newValue, current);
      if (same(current, next)) return;
      current = next;
      notify();
    });
  }

  function get() {
    return clone();
  }

  function getFilters() {
    return clone().filters;
  }

  function isEnabled(id) {
    return current.features[id] !== false;
  }

  function isSidebarVisible(id) {
    return current.sidebar[id] !== false;
  }

  function isRightSidebarVisible(id) {
    return current.rightSidebar[id] !== false;
  }

  function isTimelineFilterEnabled(id) {
    return current.timeline[id] === true;
  }

  function subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  async function save(next) {
    const normalized = normalize(next, current);
    await chrome.storage.local.set({ settings: normalized });
    if (!same(current, normalized)) {
      current = normalized;
      notify();
    }
    return clone();
  }

  function setFeature(id, enabled) {
    if (!Object.hasOwn(featureDefaults, id)) return Promise.resolve(clone());
    return save({
      ...current,
      features: { ...current.features, [id]: Boolean(enabled) }
    });
  }

  function setSidebarItem(id, visible) {
    if (!Object.hasOwn(sidebarDefaults, id)) return Promise.resolve(clone());
    return save({
      ...current,
      sidebar: { ...current.sidebar, [id]: Boolean(visible) }
    });
  }

  function setRightSidebarItem(id, visible) {
    if (!Object.hasOwn(rightSidebarDefaults, id)) return Promise.resolve(clone());
    return save({
      ...current,
      rightSidebar: { ...current.rightSidebar, [id]: Boolean(visible) }
    });
  }

  function setTimelineFilter(id, enabled) {
    if (!Object.hasOwn(timelineDefaults, id)) return Promise.resolve(clone());
    return save({
      ...current,
      timeline: { ...current.timeline, [id]: Boolean(enabled) }
    });
  }

  function setFilterOption(id, enabled) {
    if (id !== 'enabled' && id !== 'wholeWord') return Promise.resolve(clone());
    return save({
      ...current,
      filters: { ...current.filters, [id]: Boolean(enabled) }
    });
  }

  function setMutedWords(list) {
    return save({
      ...current,
      filters: { ...current.filters, mutedWords: normalizeList(list, []) }
    });
  }

  function setMutedAccounts(list) {
    return save({
      ...current,
      filters: { ...current.filters, mutedAccounts: normalizeList(list, []) }
    });
  }

  function exportSettings() {
    return JSON.stringify(clone(), null, 2);
  }

  async function importSettings(text) {
    let raw;
    try {
      raw = JSON.parse(text);
    } catch {
      throw new Error('Invalid settings JSON');
    }
    const invalidSection = value =>
      value !== undefined && (!value || typeof value !== 'object' || Array.isArray(value));
    const invalidList = value =>
      value !== undefined && !Array.isArray(value);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) ||
        !raw.features || typeof raw.features !== 'object' || Array.isArray(raw.features) ||
        invalidSection(raw.sidebar) || invalidSection(raw.rightSidebar) ||
        invalidSection(raw.timeline) || invalidSection(raw.filters) ||
        invalidList(raw.filters?.mutedWords) || invalidList(raw.filters?.mutedAccounts)) {
      throw new Error('Invalid settings object');
    }
    return save(normalize(raw, current));
  }

  return {
    version,
    featureDefaults,
    sidebarDefaults,
    rightSidebarDefaults,
    timelineDefaults,
    filterDefaults,
    load,
    init,
    get,
    getFilters,
    isEnabled,
    isSidebarVisible,
    isRightSidebarVisible,
    isTimelineFilterEnabled,
    subscribe,
    setFeature,
    setSidebarItem,
    setRightSidebarItem,
    setTimelineFilter,
    setFilterOption,
    setMutedWords,
    setMutedAccounts,
    exportSettings,
    importSettings
  };
})();
