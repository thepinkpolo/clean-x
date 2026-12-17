import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import vm from 'node:vm';

const code = await readFile(new URL('../shared/settings.js', import.meta.url), 'utf8');

function createSettings(initial = {}) {
  const data = structuredClone(initial);
  const changes = [];
  const chrome = {
    storage: {
      local: {
        async get(key) { return { [key]: structuredClone(data[key]) }; },
        async set(values) { Object.assign(data, structuredClone(values)); },
        onChanged: {
          addListener(listener) { changes.push(listener); }
        }
      }
    }
  };
  const context = vm.createContext({ chrome });
  vm.runInContext(code, context);
  const settings = vm.runInContext('xSettings', context);
  return { settings, data, emit(value) { for (const listener of changes) listener({ settings: { newValue: value } }); } };
}

test('settings default to expected feature, sidebar and timeline flags and migrate stored values', async () => {
  const { settings } = createSettings();
  assert.equal(settings.version, 3);
  assert.equal(settings.isEnabled('ads'), true);
  assert.equal(settings.isEnabled('mediaControls'), true);
  assert.equal(settings.isSidebarVisible('home'), true);
  assert.equal(settings.isSidebarVisible('compose'), true);
  assert.equal(settings.isRightSidebarVisible('trends'), true);
  assert.equal(settings.isRightSidebarVisible('whoToFollow'), true);
  assert.equal(settings.isTimelineFilterEnabled('hideReposts'), false);
  assert.equal(settings.isTimelineFilterEnabled('hideReplies'), false);
  await settings.load();

  const partial = createSettings({
    settings: {
      version: 1,
      features: { ads: false, unknown: false },
      sidebar: { explore: false, unknown: true }
    }
  });
  const loaded = await partial.settings.load();
  assert.equal(loaded.version, 3);
  assert.equal(partial.settings.isEnabled('ads'), false);
  assert.equal(partial.settings.isEnabled('grok'), true);
  assert.equal(partial.settings.isSidebarVisible('explore'), false);
  assert.equal(partial.settings.isSidebarVisible('home'), true);
  assert.equal(partial.settings.isRightSidebarVisible('trends'), true);
  assert.equal(partial.settings.isTimelineFilterEnabled('hideReplies'), false);
  assert.equal('unknown' in loaded.features, false);
  assert.equal('unknown' in loaded.sidebar, false);
});

test('all setting setters save and notify listeners', async () => {
  const { settings, data } = createSettings();
  await settings.load();
  const notifications = [];
  settings.subscribe(value => notifications.push(value));

  await settings.setFeature('ads', false);
  assert.equal(settings.isEnabled('ads'), false);
  assert.equal(data.settings.features.ads, false);
  await settings.setSidebarItem('explore', false);
  assert.equal(settings.isSidebarVisible('explore'), false);
  assert.equal(data.settings.sidebar.explore, false);
  await settings.setRightSidebarItem('trends', false);
  assert.equal(settings.isRightSidebarVisible('trends'), false);
  assert.equal(data.settings.rightSidebar.trends, false);
  await settings.setTimelineFilter('hideReposts', true);
  assert.equal(settings.isTimelineFilterEnabled('hideReposts'), true);
  assert.equal(data.settings.timeline.hideReposts, true);
  assert.equal(notifications.length, 4);
  assert.equal(notifications[3].timeline.hideReposts, true);

  await settings.setFeature('unknown', false);
  await settings.setSidebarItem('unknown', false);
  await settings.setRightSidebarItem('unknown', false);
  await settings.setTimelineFilter('unknown', true);
  assert.equal('unknown' in settings.get().features, false);
  assert.equal('unknown' in settings.get().sidebar, false);
  assert.equal('unknown' in settings.get().rightSidebar, false);
  assert.equal('unknown' in settings.get().timeline, false);
});

test('external storage changes update settings after init', async () => {
  const { settings, emit } = createSettings();
  await settings.load();
  settings.init();
  const notifications = [];
  settings.subscribe(value => notifications.push(value));
  emit({
    version: 3,
    features: { tooltips: false, grok: false },
    sidebar: { history: false },
    rightSidebar: { live: false },
    timeline: { hideReplies: true }
  });
  assert.equal(settings.isEnabled('tooltips'), false);
  assert.equal(settings.isEnabled('grok'), false);
  assert.equal(settings.isSidebarVisible('history'), false);
  assert.equal(settings.isRightSidebarVisible('live'), false);
  assert.equal(settings.isTimelineFilterEnabled('hideReplies'), true);
  assert.equal(notifications.length, 1);
  emit({
    version: 3,
    features: { tooltips: false, grok: false },
    sidebar: { history: false },
    rightSidebar: { live: false },
    timeline: { hideReplies: true }
  });
  assert.equal(notifications.length, 1);
});

test('export and import validate JSON and round-trip all setting groups', async () => {
  const { settings, data } = createSettings();
  await settings.load();
  await settings.setFeature('mediaControls', false);
  await settings.setSidebarItem('explore', false);
  await settings.setRightSidebarItem('trends', false);
  await settings.setTimelineFilter('hideReposts', true);
  const exported = settings.exportSettings();
  assert.equal(JSON.parse(exported).version, 3);
  assert.equal(JSON.parse(exported).features.mediaControls, false);
  assert.equal(JSON.parse(exported).sidebar.explore, false);
  assert.equal(JSON.parse(exported).rightSidebar.trends, false);
  assert.equal(JSON.parse(exported).timeline.hideReposts, true);

  await settings.setFeature('mediaControls', true);
  await settings.setSidebarItem('explore', true);
  await settings.setRightSidebarItem('trends', true);
  await settings.setTimelineFilter('hideReposts', false);
  await settings.importSettings(JSON.stringify({
    version: 3,
    features: { mediaControls: false, ignored: 'x' },
    sidebar: { explore: false, ignored: true },
    rightSidebar: { trends: false, ignored: true },
    timeline: { hideReposts: true, ignored: true }
  }));
  assert.equal(settings.isEnabled('mediaControls'), false);
  assert.equal(settings.isSidebarVisible('explore'), false);
  assert.equal(settings.isRightSidebarVisible('trends'), false);
  assert.equal(settings.isTimelineFilterEnabled('hideReposts'), true);
  assert.equal('ignored' in data.settings.features, false);
  assert.equal('ignored' in data.settings.sidebar, false);
  assert.equal('ignored' in data.settings.rightSidebar, false);
  assert.equal('ignored' in data.settings.timeline, false);

  await assert.rejects(() => settings.importSettings('{bad json'), /Invalid settings JSON/);
  await assert.rejects(() => settings.importSettings('[]'), /Invalid settings object/);
  for (const bad of [
    { version: 3, features: {}, sidebar: [] },
    { version: 3, features: {}, rightSidebar: null },
    { version: 3, features: {}, timeline: [] }
  ]) {
    await assert.rejects(() => settings.importSettings(JSON.stringify(bad)), /Invalid settings object/);
  }
  await settings.setRightSidebarItem('trends', true);
  await settings.importSettings(JSON.stringify({
    version: 3,
    features: { ads: 'nope' },
    sidebar: { home: 'nope' },
    rightSidebar: { trends: 'nope' },
    timeline: { hideReplies: 'nope' }
  }));
  assert.equal(settings.isEnabled('ads'), true);
  assert.equal(settings.isSidebarVisible('home'), true);
  assert.equal(settings.isRightSidebarVisible('trends'), true);
  assert.equal(settings.isTimelineFilterEnabled('hideReplies'), false);
});
