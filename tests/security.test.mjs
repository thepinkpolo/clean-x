import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { test } from 'node:test';
import { hideTypes } from '../background/counters.mjs';

const root = new URL('../', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');

async function walk(directory) {
  const entries = await readdir(new URL(`${directory}/`, root), { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = `${directory}/${entry.name}`;
    if (entry.isDirectory()) files.push(...await walk(path));
    else files.push(path);
  }
  return files;
}

test('manifest has only the specified host scope, storage access and a closed network CSP', async () => {
  const manifest = JSON.parse(await read('manifest.json'));
  assert.deepEqual(Object.keys(manifest).sort(), [
    'action', 'background', 'content_scripts', 'content_security_policy', 'default_locale', 'description',
    'icons', 'manifest_version', 'minimum_chrome_version', 'name', 'permissions', 'version'
  ]);
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.permissions, ['storage']);
  assert.equal(manifest.content_scripts.length, 1);
  const [script] = manifest.content_scripts;
  assert.deepEqual(script.matches, ['https://x.com/*', 'https://twitter.com/*']);
  assert.equal(script.world, 'ISOLATED');
  assert.ok(!script.all_frames);
  const csp = manifest.content_security_policy.extension_pages.split('; ');
  assert.ok(csp.includes("default-src 'none'"));
  assert.ok(csp.includes("connect-src 'none'"));
  assert.ok(csp.includes("script-src 'self'"));
  assert.ok(csp.includes("form-action 'none'"));
});

test('runtime source has no network APIs, page storage, synthetic interactions or code injection', async () => {
  const blocked = [
    /\b(?:fetch|XMLHttpRequest|WebSocket|WebTransport|RTCPeerConnection|EventSource|sendBeacon)\b/,
    /\b(?:localStorage|sessionStorage|indexedDB|document\s*\.\s*cookie)\b/,
    /\b(?:eval|new Function|executeScript|postMessage|dispatchEvent|click|scrollTo|scrollBy|scrollIntoView)\s*\(/,
    /\b(?:innerHTML|outerHTML|insertAdjacentHTML|createElement|appendChild|writeHTML)\b/,
    /\b(?:webRequest|declarativeNetRequest|chrome\.cookies|chrome\.tabs|chrome\.debugger)\b/,
    /(?:\b(?:src|href)\s*=\s*["']|\burl\(\s*["']?)(?:[a-z]+:)?\/\//i,
    /@import|\bimport\s*\(/,
    // A permalink or an on-screen label can contain the word analytics.
    /\b(?:setInterval|telemetry)\b|\banalytics\s*(?:[.(]|\[)/i
  ];
  for (const directory of ['content', 'background', 'popup', 'shared']) {
    for (const path of await walk(directory)) {
      const contents = await read(path);
      for (const pattern of blocked) assert.doesNotMatch(contents, pattern, path);
    }
  }
  const timeline = await read('content/timeline.js');
  assert.match(timeline, /sendMessage\(\{ type: 'recordHides', counts \}\)/);
  assert.doesNotMatch(await read('background/counters.mjs'), /storage\.session|counterEpoch/);
  assert.match(await read('content/hide.css'), /display:\s*none\s*!important/);
});

test('locale messages, popup counters and all local icon files match the manifest', async () => {
  const en = JSON.parse(await read('_locales/en/messages.json'));
  const tr = JSON.parse(await read('_locales/tr/messages.json'));
  assert.deepEqual(Object.keys(tr).sort(), Object.keys(en).sort());
  for (const source of [en, tr]) {
    assert.ok(Object.values(source).every(entry => typeof entry.message === 'string' && entry.message.trim()));
  }

  const popup = await read('popup/index.html');
  const popupTypes = [...popup.matchAll(/data-counter="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(popupTypes, hideTypes);
  for (const [, key] of popup.matchAll(/data-i18n(?:-(?:label|placeholder))?="([^"]+)"/g)) {
    assert.ok(Object.hasOwn(en, key), `missing en locale key: ${key}`);
    assert.ok(Object.hasOwn(tr, key), `missing tr locale key: ${key}`);
  }

  const { icons } = JSON.parse(await read('manifest.json'));
  for (const [size, path] of Object.entries(icons)) {
    const png = await readFile(new URL(path, root));
    assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.equal(png.readUInt32BE(16), Number(size));
    assert.equal(png.readUInt32BE(20), Number(size));
  }
});
