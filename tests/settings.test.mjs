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

test('settings default to all features enabled and merge stored values', async () => {
  const { settings } = createSettings();
  assert.equal(settings.isEnabled('ads'), true);
  assert.equal(settings.isEnabled('mediaControls'), true);
  await settings.load();

  const partial = createSettings({ settings: { version: 1, features: { ads: false, unknown: false } } });
  await partial.settings.load();
  assert.equal(partial.settings.isEnabled('ads'), false);
  assert.equal(partial.settings.isEnabled('grok'), true);
  assert.equal('unknown' in partial.settings.get().features, false);
});

test('setFeature saves and notifies listeners', async () => {
  const { settings, data } = createSettings();
  await settings.load();
  const notifications = [];
  settings.subscribe(value => notifications.push(value));
  await settings.setFeature('ads', false);
  assert.equal(settings.isEnabled('ads'), false);
  assert.equal(data.settings.features.ads, false);
  assert.equal(notifications.length, 1);
  assert.equal(notifications[0].features.ads, false);
  await settings.setFeature('unknown', false);
  assert.equal('unknown' in settings.get().features, false);
});

test('external storage changes update settings after init', async () => {
  const { settings, emit } = createSettings();
  await settings.load();
  settings.init();
  const notifications = [];
  settings.subscribe(value => notifications.push(value));
  emit({ version: 1, features: { tooltips: false, grok: false } });
  assert.equal(settings.isEnabled('tooltips'), false);
  assert.equal(settings.isEnabled('grok'), false);
  assert.equal(notifications.length, 1);
  emit({ version: 1, features: { tooltips: false, grok: false } });
  assert.equal(notifications.length, 1);
});

test('export and import validate JSON and round-trip feature flags', async () => {
  const { settings, data } = createSettings();
  await settings.load();
  await settings.setFeature('mediaControls', false);
  const exported = settings.exportSettings();
  assert.deepEqual(JSON.parse(exported).features.mediaControls, false);

  await settings.setFeature('mediaControls', true);
  await settings.importSettings(JSON.stringify({ version: 1, features: { mediaControls: false, ignored: 'x' } }));
  assert.equal(settings.isEnabled('mediaControls'), false);
  assert.equal('ignored' in data.settings.features, false);

  await assert.rejects(() => settings.importSettings('{bad json'), /Invalid settings JSON/);
  await assert.rejects(() => settings.importSettings('[]'), /Invalid settings object/);
  await settings.importSettings(JSON.stringify({ version: 1, features: { ads: 'nope' } }));
  assert.equal(settings.isEnabled('ads'), true);
});
