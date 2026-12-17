import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import vm from 'node:vm';

const code = await readFile(new URL('../content/features/registry.js', import.meta.url), 'utf8');

function createRegistry({ enabled = {}, context = null } = {}) {
  const registryContext = vm.createContext({
    xSettings: { isEnabled: id => enabled[id] !== false },
    xPostContext: { postContext: () => context }
  });
  vm.runInContext(code, registryContext);
  return vm.runInContext('xFeatureRegistry', registryContext);
}

test('post features run in registration order and respect settings', () => {
  const context = { status: { handle: 'x', id: '1' }, modern: true, mediaReply: false };
  const registry = createRegistry({ enabled: { first: true, second: true }, context });
  registry.register({
    id: 'first', kind: 'post', settingKey: 'first',
    inspect: () => ({ target: 'first' })
  });
  registry.register({
    id: 'second', kind: 'post', settingKey: 'second',
    inspect: () => ({ target: 'second' })
  });
  assert.equal(registry.inspectPost({}).target, 'first');

  const disabledFirst = createRegistry({ enabled: { first: false, second: true }, context });
  disabledFirst.register({
    id: 'first', kind: 'post', settingKey: 'first',
    inspect: () => ({ target: 'first' })
  });
  disabledFirst.register({
    id: 'second', kind: 'post', settingKey: 'second',
    inspect: () => ({ target: 'second' })
  });
  assert.equal(disabledFirst.inspectPost({}).target, 'second');
});

test('ui features expose selectors and return the first matching kind', () => {
  const registry = createRegistry({ enabled: { one: true, two: true } });
  registry.register({
    id: 'one', kind: 'ui', settingKey: 'one', selector: '[data-one]',
    match: () => 'grokButtons'
  });
  registry.register({
    id: 'two', kind: 'ui', settingKey: 'two', selector: '[data-two]',
    match: () => 'captionButtons'
  });
  assert.equal(registry.uiSelector(), '[data-one], [data-two]');
  assert.equal(registry.uiKind({}, () => ''), 'grokButtons');
});

test('diagnose summarizes post context and feature matches', () => {
  const context = {
    status: { handle: 'fixture', id: '123' },
    modern: true,
    mediaReply: false,
    author: {},
    text: null,
    attachments: {},
    quote: null,
    card: null
  };
  const registry = createRegistry({ enabled: { ads: true, muted: false }, context });
  registry.register({
    id: 'ads', kind: 'post', settingKey: 'ads',
    inspect: () => ({ target: 'row' })
  });
  registry.register({
    id: 'muted', kind: 'post', settingKey: 'muted',
    inspect: () => null
  });
  const result = JSON.parse(JSON.stringify(registry.diagnose({})));
  assert.deepEqual(result.context, {
    status: { handle: 'fixture', id: '123' },
    modern: true,
    mediaReply: false,
    hasAuthor: true,
    hasText: false,
    hasAttachments: true,
    hasQuote: false,
    hasCard: false
  });
  assert.deepEqual(result.features, [
    { id: 'ads', enabled: true, matched: true },
    { id: 'muted', enabled: false, matched: false }
  ]);
  const emptyRegistry = createRegistry({ context: null });
  assert.deepEqual(JSON.parse(JSON.stringify(emptyRegistry.diagnose({}))), {
    context: null,
    features: []
  });
});
