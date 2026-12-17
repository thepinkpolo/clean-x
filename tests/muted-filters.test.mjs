import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import vm from 'node:vm';

const code = await readFile(new URL('../content/features/muted-filters.js', import.meta.url), 'utf8');

function createFilters(filters) {
  let current = structuredClone(filters);
  let registered = null;
  const context = vm.createContext({
    xAdapter: {
      parseProfileHandle(href) {
        const match = /^\/([a-z0-9_]{1,15})\/?$/i.exec(href || '');
        return match ? match[1] : null;
      },
      normalizeLabel(text) { return String(text || '').replace(/\s+/g, ' ').trim(); }
    },
    xSettings: { getFilters: () => structuredClone(current) },
    xPostContext: { hideTarget: () => 'target', articleStatus: () => null },
    xFeatureRegistry: { register(feature) { registered = feature; } }
  });
  vm.runInContext(code, context);
  const muted = vm.runInContext('xMutedFilters', context);
  return { muted, feature: registered, setFilters(next) { current = structuredClone(next); } };
}

const baseFilters = {
  enabled: true,
  wholeWord: false,
  mutedWords: [],
  mutedAccounts: []
};

test('Turkish-aware folding and account normalization', () => {
  const { muted } = createFilters(baseFilters);
  assert.equal(muted.fold('İSTANBUL Iğdır ÇĞÖŞÜ'), 'istanbul igdir cgosu');
  assert.equal(muted.normalizeAccount('@Foo'), 'foo');
  assert.equal(muted.normalizeAccount('https://x.com/Foo/'), 'foo');
  assert.equal(muted.normalizeAccount('twitter.com/foo?x=1'), 'foo');
  assert.equal(muted.normalizeAccount('/foo'), 'foo');
  assert.equal(muted.normalizeAccount('bad handle!'), '');
  assert.equal(muted.normalizeAccount(''), '');
});

test('word and account matchers handle case, whole words, regex specials and empty lists', () => {
  const { muted } = createFilters(baseFilters);
  const author = {
    querySelectorAll: () => [{ getAttribute: () => '/TargetUser' }],
    textContent: '@TargetUser'
  };

  assert.equal(muted.buildMatcher({ ...baseFilters }), null);
  assert.equal(muted.buildMatcher({ ...baseFilters, enabled: false, mutedWords: ['reklam'] }), null);

  const contains = muted.buildMatcher({
    ...baseFilters,
    mutedWords: ['reklam', 'İSTANBUL', 'reklam'],
    mutedAccounts: ['https://x.com/TargetUser']
  });
  assert.equal(contains.matches({ text: { textContent: 'İstanbul reklam metni' }, author: null }), true);
  assert.equal(contains.matches({ text: { textContent: 'Normal metin' }, author: null }), false);
  assert.equal(contains.matches({ text: { textContent: 'Normal metin' }, author }), true);

  const whole = muted.buildMatcher({ ...baseFilters, wholeWord: true, mutedWords: ['test'] });
  assert.equal(whole.matches({ text: { textContent: 'Bu bir test gönderisi' }, author: null }), true);
  assert.equal(whole.matches({ text: { textContent: 'testing kelimesi' }, author: null }), false);

  const special = muted.buildMatcher({ ...baseFilters, mutedWords: ['C++', '[test]'] });
  assert.equal(special.matches({ text: { textContent: 'C++ ve [test] (deneme) $100' }, author: null }), true);
  assert.equal(special.matches({ text: { textContent: 'C ve test' }, author: null }), false);
});

test('muted filter feature reports kind filters and respects disabled state', () => {
  const { feature, setFilters } = createFilters({
    ...baseFilters,
    mutedWords: ['reklam']
  });
  assert.equal(feature.kind, 'post');
  assert.equal(feature.counterTypes[0], 'filters');
  const match = feature.inspect({
    article: {},
    status: { id: '1002' },
    feed: 'feed',
    text: { textContent: 'Reklam gibi görünen metin' },
    author: null
  });
  assert.equal(match.target, 'target');
  assert.equal(match.id, '1002');
  assert.equal(match.feed, 'feed');

  setFilters({ ...baseFilters, enabled: false, mutedWords: ['reklam'] });
  assert.equal(feature.inspect({
    article: {}, status: { id: '1002' }, feed: 'feed',
    text: { textContent: 'Reklam' }, author: null
  }), null);
});

test('matcher stays fast with maximum-sized word lists and long text', () => {
  const { muted } = createFilters(baseFilters);
  const words = Array.from({ length: 200 }, (_, index) => `kelime${index}`);
  const matcher = muted.buildMatcher({ ...baseFilters, wholeWord: true, mutedWords: words });
  const text = { textContent: `${'normal metin '.repeat(500)}kelime199 burada` };
  const started = Date.now();
  for (let index = 0; index < 100; index++) {
    assert.equal(matcher.matches({ text, author: null }), true);
  }
  assert.ok(Date.now() - started < 2000);
});
