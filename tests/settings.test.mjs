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

test('settings default to all features and sidebar items enabled and merge stored values', async () => {
  const { settings } = createSettings();
  assert.equal(settings.version, 2);
  assert.equal(settings.isEnabled('ads'), true);
  assert.equal(settings.isEnabled('mediaControls'), true);
  assert.equal(settings.isSidebarVisible('home'), true);
  assert.equal(settings.isSidebarVisible('compose'), true);
  await settings.load();

  const partial = createSettings({
    settings: { version: 1, features: { ads: false, unknown: false }, sidebar: { explore: false, unknown: true } }
  });
  const loaded = await partial.settings.load();
  assert.equal(loaded.version, 2);
  assert.equal(partial.settings.isEnabled('ads'), false);
  assert.equal(partial.settings.isEnabled('grok'), true);
  assert.equal(partial.settings.isSidebarVisible('explore'), false);
  assert.equal(partial.settings.isSidebarVisible('home'), true);
  assert.equal('unknown' in loaded.features, false);
  assert.equal('unknown' in loaded.sidebar, false);
});

test('setFeature and setSidebarItem save and notify listeners', async () => {
  const { settings, data } = createSettings();
  await settings.load();
  const notifications = [];
  settings.subscribe(value => notifications.push(value));
  await settings.setFeature('ads', false);
  assert.equal(settings.isEnabled('ads'), false);
  assert.equal(data.settings.features.ads, false);
  assert.equal(notifications.length, 1);
  assert.equal(notifications[0].features.ads, false);

  await settings.setSidebarItem('explore', false);
  assert.equal(settings.isSidebarVisible('explore'), false);
  assert.equal(data.settings.sidebar.explore, false);
  assert.equal(notifications.length, 2);
  assert.equal(notifications[1].sidebar.explore, false);

  await settings.setFeature('unknown', false);
  await settings.setSidebarItem('unknown', false);
  assert.equal('unknown' in settings.get().features, false);
  assert.equal('unknown' in settings.get().sidebar, false);
});

test('external storage changes update settings after init', async () => {
  const { settings, emit } = createSettings();
  await settings.load();
  settings.init();
  const notifications = [];
  settings.subscribe(value => notifications.push(value));
  emit({ version: 2, features: { tooltips: false, grok: false }, sidebar: { history: false } });
  assert.equal(settings.isEnabled('tooltips'), false);
  assert.equal(settings.isEnabled('grok'), false);
  assert.equal(settings.isSidebarVisible('history'), false);
  assert.equal(notifications.length, 1);
  emit({ version: 2, features: { tooltips: false, grok: false }, sidebar: { history: false } });
  assert.equal(notifications.length, 1);
});

test('export and import validate JSON and round-trip feature and sidebar flags', async () => {
  const { settings, data } = createSettings();
  await settings.load();
  await settings.setFeature('mediaControls', false);
  await settings.setSidebarItem('explore', false);
  const exported = settings.exportSettings();
  assert.equal(JSON.parse(exported).features.mediaControls, false);
  assert.equal(JSON.parse(exported).sidebar.explore, false);

  await settings.setFeature('mediaControls', true);
  await settings.setSidebarItem('explore', true);
  await settings.importSettings(JSON.stringify({
    version: 2,
    features: { mediaControls: false, ignored: 'x' },
    sidebar: { explore: false, ignored: true }
  }));
  assert.equal(settings.isEnabled('mediaControls'), false);
  assert.equal(settings.isSidebarVisible('explore'), false);
  assert.equal('ignored' in data.settings.features, false);
  assert.equal('ignored' in data.settings.sidebar, false);

  await assert.rejects(() => settings.importSettings('{bad json'), /Invalid settings JSON/);
  await assert.rejects(() => settings.importSettings('[]'), /Invalid settings object/);
  await assert.rejects(() => settings.importSettings(JSON.stringify({
    version: 2, features: {}, sidebar: []
  })), /Invalid settings object/);
  await settings.importSettings(JSON.stringify({
    version: 2, features: { ads: 'nope' }, sidebar: { home: 'nope' }
  }));
  assert.equal(settings.isEnabled('ads'), true);
  assert.equal(settings.isSidebarVisible('home'), true);
});
