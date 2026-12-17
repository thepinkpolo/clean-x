import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import vm from 'node:vm';

const code = await readFile(new URL('../content/x-adapter.js', import.meta.url), 'utf8');
const context = vm.createContext({ URL });
vm.runInContext(code, context);
const adapter = vm.runInContext('xAdapter', context);

test('adapter parses X status, media and profile paths', () => {
  const first = adapter.parseStatus('/Foo/status/123');
  assert.equal(first?.handle, 'Foo');
  assert.equal(first?.id, '123');
  const second = adapter.parseStatus('https://x.com/foo/status/456/');
  assert.equal(second?.handle, 'foo');
  assert.equal(second?.id, '456');
  assert.equal(adapter.parseStatus('/foo/status/not-a-number'), null);
  assert.equal(adapter.parseStatus('/foo'), null);

  assert.equal(adapter.parseMediaPostId('/foo/status/123/photo/1'), '123');
  assert.equal(adapter.parseMediaPostId('/i/web/status/456/video/2'), '456');
  assert.equal(adapter.parseMediaPostId('/foo/status/123'), null);

  assert.equal(adapter.parseProfileHandle('/Foo/'), 'Foo');
  assert.equal(adapter.parseProfileHandle('https://twitter.com/foo'), 'foo');
  assert.equal(adapter.parseProfileHandle('/foo/status/1'), null);
});

test('adapter recognizes only exact ad labels and domains', () => {
  assert.equal(adapter.parseAdLabel(' Reklam ')?.domain, null);
  assert.equal(adapter.parseAdLabel('\u200fAd\u200e')?.domain, null);
  assert.equal(adapter.parseAdLabel('Ad from Shop.Example')?.domain, 'shop.example');
  assert.equal(adapter.parseAdLabel('adj.st adresinden reklam')?.domain, 'adj.st');
  assert.equal(adapter.parseAdLabel('This post mentions reklam'), null);
  assert.equal(adapter.parseAdLabel('Ad from not a domain'), null);
});

test('adapter validates twclid links as https without credentials', () => {
  assert.equal(adapter.hasTwclidUrl({ href: 'https://example.com/offer?twclid=1' }), true);
  assert.equal(adapter.hasTwclidUrl({ href: 'https://example.com/offer?utm=1&twclid=1' }), true);
  assert.equal(adapter.hasTwclidUrl({ href: 'http://example.com/offer?twclid=1' }), false);
  assert.equal(adapter.hasTwclidUrl({ href: 'https://user:pass@example.com/?twclid=1' }), false);
  assert.equal(adapter.hasTwclidUrl({ href: 'https://example.com/offer' }), false);
  assert.equal(adapter.hasTwclidUrl({ href: 'not a url' }), false);
});
