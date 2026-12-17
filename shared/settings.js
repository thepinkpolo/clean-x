'use strict';

// Versioned settings shared by the content scripts and popup.
const xSettings = (() => {
  const version = 2;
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
  const defaults = Object.freeze({ features: featureDefaults, sidebar: sidebarDefaults });
  const listeners = new Set();
  let current = normalize();
  let initialized = false;

  function normalize(raw, base = defaults) {
    const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const baseFeatures = base?.features || featureDefaults;
    const baseSidebar = base?.sidebar || sidebarDefaults;
    const sourceFeatures = source.features && typeof source.features === 'object' && !Array.isArray(source.features)
      ? source.features
      : {};
    const sourceSidebar = source.sidebar && typeof source.sidebar === 'object' && !Array.isArray(source.sidebar)
      ? source.sidebar
      : {};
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
    return { version, features, sidebar };
  }

  function clone(settings = current) {
    return {
      version: settings.version,
      features: { ...settings.features },
      sidebar: { ...settings.sidebar }
    };
  }

  function same(left, right) {
    return Object.keys(featureDefaults).every(id => left.features[id] === right.features[id]) &&
      Object.keys(sidebarDefaults).every(id => left.sidebar[id] === right.sidebar[id]);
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

  function isEnabled(id) {
    return current.features[id] !== false;
  }

  function isSidebarVisible(id) {
    return current.sidebar[id] !== false;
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
      version,
      features: { ...current.features, [id]: Boolean(enabled) },
      sidebar: current.sidebar
    });
  }

  function setSidebarItem(id, visible) {
    if (!Object.hasOwn(sidebarDefaults, id)) return Promise.resolve(clone());
    return save({
      version,
      features: current.features,
      sidebar: { ...current.sidebar, [id]: Boolean(visible) }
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
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) ||
        !raw.features || typeof raw.features !== 'object' || Array.isArray(raw.features) ||
        (raw.sidebar !== undefined &&
          (!raw.sidebar || typeof raw.sidebar !== 'object' || Array.isArray(raw.sidebar)))) {
      throw new Error('Invalid settings object');
    }
    return save(normalize(raw, current));
  }

  return {
    version,
    featureDefaults,
    sidebarDefaults,
    load,
    init,
    get,
    isEnabled,
    isSidebarVisible,
    subscribe,
    setFeature,
    setSidebarItem,
    exportSettings,
    importSettings
  };
})();
