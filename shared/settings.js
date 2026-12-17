'use strict';

// Versioned settings shared by the content scripts and popup.
const xSettings = (() => {
  const version = 1;
  const featureDefaults = Object.freeze({
    ads: true,
    grok: true,
    profileCards: true,
    tooltips: true,
    mediaControls: true
  });
  const listeners = new Set();
  let current = normalize();
  let initialized = false;

  function normalize(raw, base = featureDefaults) {
    const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const sourceFeatures = source.features && typeof source.features === 'object' && !Array.isArray(source.features)
      ? source.features
      : {};
    const features = {};
    for (const id of Object.keys(featureDefaults)) {
      const value = sourceFeatures[id];
      features[id] = typeof value === 'boolean' ? value : base[id];
    }
    return { version, features };
  }

  function clone(settings = current) {
    return { version: settings.version, features: { ...settings.features } };
  }

  function same(left, right) {
    return Object.keys(featureDefaults).every(id => left.features[id] === right.features[id]);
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
      const next = normalize(changes.settings.newValue, current.features);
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

  function subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  async function save(next) {
    const normalized = normalize(next, current.features);
    await chrome.storage.local.set({ settings: normalized });
    if (!same(current, normalized)) {
      current = normalized;
      notify();
    }
    return clone();
  }

  function setFeature(id, enabled) {
    if (!Object.hasOwn(featureDefaults, id)) return Promise.resolve(clone());
    return save({ version, features: { ...current.features, [id]: Boolean(enabled) } });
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
        !raw.features || typeof raw.features !== 'object' || Array.isArray(raw.features)) {
      throw new Error('Invalid settings object');
    }
    return save(normalize(raw, current.features));
  }

  return {
    version,
    featureDefaults,
    load,
    init,
    get,
    isEnabled,
    subscribe,
    setFeature,
    exportSettings,
    importSettings
  };
})();
