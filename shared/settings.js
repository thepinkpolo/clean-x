'use strict';

// Versioned settings shared by the content scripts and popup.
const xSettings = (() => {
  const version = 3;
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
  const defaults = Object.freeze({
    features: featureDefaults,
    sidebar: sidebarDefaults,
    rightSidebar: rightSidebarDefaults,
    timeline: timelineDefaults
  });
  const listeners = new Set();
  let current = normalize();
  let initialized = false;

  function normalize(raw, base = defaults) {
    const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const baseFeatures = base?.features || featureDefaults;
    const baseSidebar = base?.sidebar || sidebarDefaults;
    const baseRightSidebar = base?.rightSidebar || rightSidebarDefaults;
    const baseTimeline = base?.timeline || timelineDefaults;
    const section = (value, fallback) =>
      value && typeof value === 'object' && !Array.isArray(value) ? value : fallback;
    const sourceFeatures = section(source.features, {});
    const sourceSidebar = section(source.sidebar, {});
    const sourceRightSidebar = section(source.rightSidebar, {});
    const sourceTimeline = section(source.timeline, {});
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
    return { version, features, sidebar, rightSidebar, timeline };
  }

  function clone(settings = current) {
    return {
      version: settings.version,
      features: { ...settings.features },
      sidebar: { ...settings.sidebar },
      rightSidebar: { ...settings.rightSidebar },
      timeline: { ...settings.timeline }
    };
  }

  function same(left, right) {
    const groupSame = (a, b) => Object.keys(a).every(id => a[id] === b[id]);
    return groupSame(left.features, right.features) &&
      groupSame(left.sidebar, right.sidebar) &&
      groupSame(left.rightSidebar, right.rightSidebar) &&
      groupSame(left.timeline, right.timeline);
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
      version,
      features: { ...current.features, [id]: Boolean(enabled) },
      sidebar: current.sidebar,
      rightSidebar: current.rightSidebar,
      timeline: current.timeline
    });
  }

  function setSidebarItem(id, visible) {
    if (!Object.hasOwn(sidebarDefaults, id)) return Promise.resolve(clone());
    return save({
      version,
      features: current.features,
      sidebar: { ...current.sidebar, [id]: Boolean(visible) },
      rightSidebar: current.rightSidebar,
      timeline: current.timeline
    });
  }

  function setRightSidebarItem(id, visible) {
    if (!Object.hasOwn(rightSidebarDefaults, id)) return Promise.resolve(clone());
    return save({
      version,
      features: current.features,
      sidebar: current.sidebar,
      rightSidebar: { ...current.rightSidebar, [id]: Boolean(visible) },
      timeline: current.timeline
    });
  }

  function setTimelineFilter(id, enabled) {
    if (!Object.hasOwn(timelineDefaults, id)) return Promise.resolve(clone());
    return save({
      version,
      features: current.features,
      sidebar: current.sidebar,
      rightSidebar: current.rightSidebar,
      timeline: { ...current.timeline, [id]: Boolean(enabled) }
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
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) ||
        !raw.features || typeof raw.features !== 'object' || Array.isArray(raw.features) ||
        invalidSection(raw.sidebar) || invalidSection(raw.rightSidebar) || invalidSection(raw.timeline)) {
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
    load,
    init,
    get,
    isEnabled,
    isSidebarVisible,
    isRightSidebarVisible,
    isTimelineFilterEnabled,
    subscribe,
    setFeature,
    setSidebarItem,
    setRightSidebarItem,
    setTimelineFilter,
    exportSettings,
    importSettings
  };
})();
