import assert from 'node:assert/strict';
import { mkdtemp, readFile, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const playwright = process.env.PLAYWRIGHT_MODULE
  ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href
  : 'playwright';
const { chromium } = await import(playwright);
const extension = fileURLToPath(new URL('../', import.meta.url));
const fixture = await readFile(new URL('./fixtures/timeline.html', import.meta.url), 'utf8');
const discussion = await readFile(new URL('./fixtures/discussion.html', import.meta.url), 'utf8');
const interfacePage = await readFile(new URL('./fixtures/interface.html', import.meta.url), 'utf8');
const mediaViewer = await readFile(new URL('./fixtures/media-viewer.html', import.meta.url), 'utf8');
const mediaSidebar = await readFile(new URL('./fixtures/media-sidebar.html', import.meta.url), 'utf8');
const imageAd = await readFile(new URL('./fixtures/image-ad.html', import.meta.url), 'utf8');
const headerLabel = await readFile(new URL('./fixtures/header-label.html', import.meta.url), 'utf8');
const sidebarPage = await readFile(new URL('./fixtures/sidebar.html', import.meta.url), 'utf8');
const rightSidebarPage = await readFile(new URL('./fixtures/right-sidebar.html', import.meta.url), 'utf8');
const timelineFiltersPage = await readFile(new URL('./fixtures/timeline-filters.html', import.meta.url), 'utf8');
const mutedFiltersPage = await readFile(new URL('./fixtures/muted-filters.html', import.meta.url), 'utf8');
const virtualReplies = await readFile(new URL('./fixtures/virtual-replies.html', import.meta.url), 'utf8');
const fixtures = new Map([
  ['/home', fixture], ['/fixture/status/200', discussion], ['/fixture/ui', interfacePage],
  ['/fixture/status/200/photo/1', mediaViewer], ['/fixture/status/300', imageAd],
  ['/fixture/status/400', virtualReplies], ['/fixture/header-label', headerLabel],
  ['/fixture/status/500/photo/1', mediaSidebar], ['/fixture/sidebar', sidebarPage],
  ['/fixture/right-sidebar', rightSidebarPage], ['/fixture/timeline-filters', timelineFiltersPage],
  ['/fixture/muted-filters', mutedFiltersPage]
]);
const hiddenAttribute = 'data-xadblock-hidden';

async function launch(profile, language) {
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium',
    executablePath: process.env.CHROMIUM_PATH || undefined,
    headless: true,
    viewport: { width: 344, height: 680 },
    args: [
      `--disable-extensions-except=${extension}`,
      `--load-extension=${extension}`,
      '--host-resolver-rules=MAP * ~NOTFOUND',
      '--no-proxy-server',
      '--no-pings',
      ...(language ? [`--lang=${language}`] : [])
    ]
  });
  await context.route(/^https?:/, route => {
    const url = new URL(route.request().url());
    if (route.request().isNavigationRequest() &&
        ['https://x.com', 'https://twitter.com'].includes(url.origin) && fixtures.has(url.pathname)) {
      return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fixtures.get(url.pathname) });
    }
    return route.abort();
  });
  return context;
}

async function withExtensionContext(run, language) {
  const tempRoot = await realpath(tmpdir());
  const profile = await mkdtemp(join(tempRoot, 'x-adblock-'));
  let context;
  try {
    context = await launch(profile, language);
    return await run(context);
  } finally {
    try {
      await context?.close();
    } finally {
      assert.equal(dirname(await realpath(profile)), tempRoot);
      await rm(profile, { recursive: true, force: true, maxRetries: 3 });
    }
  }
}

async function openPopup(context) {
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker', { timeout: 5000 });
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${new URL(worker.url()).host}/popup/index.html`);
  await popup.waitForFunction(() => /^\d/.test(document.querySelector('#total').textContent));
  return { worker, popup };
}

async function openTimeline(context, host) {
  const page = await context.newPage();
  await page.goto(`https://${host}/home`);
  return page;
}

async function openFixture(context, path) {
  const page = await context.newPage();
  await page.goto(`https://x.com${path}`);
  return page;
}

async function openPopupSection(popup, id) {
  const section = popup.locator(`#${id}`);
  if (!(await section.evaluate(node => node.open))) {
    await popup.locator(`#${id} > summary`).click();
  }
  await popup.waitForFunction(id => document.getElementById(id)?.open === true, id);
}

const waitForText = (page, selector, value) => page.waitForFunction(
  ({ selector, value }) => document.querySelector(selector)?.textContent === String(value),
  { selector, value }, { timeout: 5000 }
);

const waitForHide = (page, selector, hidden) => page.waitForFunction(
  ({ selector, hidden, hiddenAttribute }) => {
    const node = document.querySelector(selector);
    return node && node.hasAttribute(hiddenAttribute) === hidden &&
      (getComputedStyle(node).display === 'none') === hidden;
  },
  { selector, hidden, hiddenAttribute }, { timeout: 5000 }
);

const waitForUi = (page, selector, hidden) => page.waitForFunction(
  ({ selector, hidden, uiAttribute }) => {
    const node = document.querySelector(selector);
    return node && node.hasAttribute(uiAttribute) === hidden &&
      (getComputedStyle(node).display === 'none') === hidden;
  },
  { selector, hidden, uiAttribute: 'data-xadblock-ui' }, { timeout: 5000 }
);

const expectHidden = async (page, ids, hidden) => {
  for (const id of ids) await waitForHide(page, `#${id}`, hidden);
};
const readStats = popup => popup.locator('.stats dd').allTextContents();
const badge = worker => worker.evaluate(() => chrome.action.getBadgeText({}));

test('unpacked Chromium extension hides, restores, counts, localizes and persists on offline timelines', { timeout: 60000 }, async () => {
  const tempRoot = await realpath(tmpdir());
  const profile = await mkdtemp(join(tempRoot, 'x-adblock-'));
  let context;
  try {
    context = await launch(profile);
    const { worker, popup } = await openPopup(context);
    await worker.evaluate(() => chrome.storage.local.set({
      enabled: false,
      stats: { total: 695, day: '2026-11-25', today: 87, session: 4, totalsByType: { grokButtons: 53 } }
    }));
    await popup.waitForFunction(async () => {
      const { stats } = await chrome.storage.local.get('stats');
      return stats.format === 1 && Object.values(stats.totalsByType).every(count => count === 0);
    });
    const pageErrors = [];
    popup.on('pageerror', error => pageErrors.push(error.message));
    const [first, second] = await Promise.all([openTimeline(context, 'x.com'), openTimeline(context, 'twitter.com')]);
    await waitForText(popup, '#total', 24);
    assert.deepEqual(await readStats(popup), ['24']);
    await waitForText(popup, '[data-counter="ads"]', 24);
    assert.equal(await badge(worker), '');

    for (const page of [first, second]) {
      await expectHidden(page, [
        'turkish', 'old', 'english', 'modern-header', 'video-ad', 'shared-ad',
        'article-video-domain-ad', 'article-image-domain-ad', 'article-video-cta-ad', 'article-image-cta-ad',
        'article-mismatched-domain', 'article-no-media-ad'
      ], true);
      await expectHidden(page, [
        'normal', 'quote', 'ambiguous', 'shared', 'shared-organic', 'unsupported', 'video-normal',
        'article-text-normal', 'article-media-normal', 'article-media-no-time', 'article-link-preview',
        'article-twclid-text', 'article-author-time', 'article-quoted-ad'
      ], false);
      assert.equal(await page.locator('#site-hidden').getAttribute(hiddenAttribute), null);
      assert.equal(await page.locator(`[${hiddenAttribute}]`).count(), 12);
      assert.equal(await page.evaluate(() => typeof globalThis.xAdblockRules), 'undefined');
    }
    const unrelated = await context.newPage();
    await unrelated.route('https://example.test/home', route => route.fulfill({
      contentType: 'text/html; charset=utf-8', body: fixture
    }));
    await unrelated.goto('https://example.test/home');
    await waitForHide(unrelated, '#turkish', false);

    // Simulate scrolling and SPA routing using fixture DOM changes only.
    await first.evaluate(() => {
      history.pushState({}, '', '/next');
      const clone = document.querySelector('#turkish').cloneNode(true);
      clone.id = 'duplicate';
      clone.removeAttribute('data-xadblock-hidden');
      document.querySelector('#legacy').append(clone);
      const added = clone.cloneNode(true);
      added.id = 'dynamic';
      added.querySelector('a').setAttribute('href', '/fixture/status/109');
      added.querySelector('[data-ad-disclosure]').textContent = 'Reklam';
      document.querySelector('#legacy').append(added);
    });
    await waitForHide(first, '#duplicate', true);
    await waitForHide(first, '#dynamic', true);
    await waitForText(popup, '#total', 25);

    await first.locator('#dynamic [data-ad-disclosure]').evaluate(node => { node.firstChild.data = 'Organic'; });
    await waitForHide(first, '#dynamic', false);
    await first.locator('#dynamic').evaluate(node => {
      node.querySelector('a').setAttribute('href', '/fixture/status/110');
      node.querySelector('[data-ad-disclosure]').firstChild.data = 'Ad from example.net';
    });
    await waitForHide(first, '#dynamic', true);
    await waitForText(popup, '#total', 26);

    // A changed structural marker must reveal a recycled post immediately.
    await first.locator('#dynamic').evaluate(node => { node.removeAttribute('data-testid'); });
    await waitForHide(first, '#dynamic', false);
    await first.locator('#dynamic').evaluate(node => { node.setAttribute('data-testid', 'cellInnerDiv'); });
    await waitForHide(first, '#dynamic', true);
    await first.locator('#modern-header article div div').first().evaluate(node => { node.className = ''; });
    await waitForHide(first, '#modern-header', false);
    await first.locator('#article-video-cta-ad svg').evaluate(node => { node.setAttribute('data-icon', 'icon-external'); });
    await waitForHide(first, '#article-video-cta-ad', true);
    await first.locator('#article-mismatched-domain a[target="_blank"] > div').evaluate(node => {
      node.textContent = 'shop.example';
    });
    await waitForHide(first, '#article-mismatched-domain', false);
    await first.locator('#article-mismatched-domain a[target="_blank"] > div').evaluate(node => {
      node.textContent = 'shop.example adresinden reklam';
    });
    await waitForHide(first, '#article-mismatched-domain', true);

    await first.goto('https://x.com/fixture/status/200');
    await expectHidden(first, ['discussion-ad', 'discussion-ad-no-shell', 'discussion-unrelated-media'], true);
    await expectHidden(first, ['original-post', 'discussion-organic'], false);
    await waitForText(popup, '#total', 30);
    await first.locator('#discussion-ad a[href*="twclid"]').evaluateAll(links => {
      for (const link of links) link.setAttribute('href', 'https://www.sponsor.example/');
    });
    await waitForHide(first, '#discussion-ad', false);
    await first.locator('#discussion-ad a[href*="sponsor.example"]').evaluateAll(links => {
      for (const link of links) link.setAttribute('href', 'https://www.sponsor.example/?utm_medium=cpc&twclid=fixture');
    });
    await waitForHide(first, '#discussion-ad', true);

    await waitForHide(second, '#old', true);
    assert.deepEqual(await readStats(popup), ['30']);

    const messages = await popup.evaluate(() => [
      chrome.i18n.getUILanguage(),
      chrome.i18n.getMessage('totalLabel'),
      document.querySelector('.total dt').textContent
    ]);
    assert.equal(messages[1], messages[2]);
    assert.equal(messages[1], messages[0].startsWith('tr') ? 'Toplam gizlenen öğe' : 'Total items hidden');

    assert.equal(await popup.locator('button').count(), 3);
    assert.equal(await popup.locator('input[data-feature]').count(), 5);
    const retiredReply = await popup.evaluate(async () => {
      const send = request => chrome.runtime.sendMessage(request).catch(() => undefined);
      return Boolean((await send({ type: 'setEnabled', enabled: false }))?.ok);
    });
    assert.equal(retiredReply, false);
    assert.deepEqual(await readStats(popup), ['30']);
    await waitForText(popup, '[data-counter="ads"]', 30);
    assert.equal(await popup.locator('.breakdown dd').count(), 12);

    if (process.env.X_ADBLOCK_POPUP_SCREENSHOT) {
      await popup.locator('main').screenshot({ path: process.env.X_ADBLOCK_POPUP_SCREENSHOT });
    }
    assert.deepEqual(pageErrors, []);
    await worker.evaluate(() => chrome.action.setBadgeText({ text: '142' }));
    await context.close();

    context = await launch(profile, 'en-US');
    const restarted = await openPopup(context);
    assert.deepEqual(await readStats(restarted.popup), ['30']);
    assert.equal(await badge(restarted.worker), '');
    assert.equal(await restarted.popup.locator('.total dt').textContent(), 'Total items hidden');
    await waitForText(restarted.popup, '[data-counter="ads"]', 30);
  } finally {
    try {
      await context?.close();
    } finally {
      assert.equal(dirname(await realpath(profile)), tempRoot);
      await rm(profile, { recursive: true, force: true, maxRetries: 3 });
    }
  }
});

test('interface filters hide controls, cards and tooltips and persist counters across failures', { timeout: 30000 }, async () => {
  await withExtensionContext(async context => {
    const { worker, popup } = await openPopup(context);
    const ui = await context.newPage();
    await ui.goto('https://x.com/fixture/ui');
    const uiHidden = 'data-xadblock-ui';
    const waitForUi = (selector, hidden) => ui.waitForFunction(({ selector, hidden, uiHidden }) => {
      const node = document.querySelector(selector);
      return node && node.hasAttribute(uiHidden) === hidden && (getComputedStyle(node).display === 'none') === hidden;
    }, { selector, hidden, uiHidden }, { timeout: 5000 });
    for (const id of ['post-grok', 'icon-grok', 'pip', 'captions', 'video-settings', 'photo-edit', 'image-edit-redirect']) {
      await waitForUi(`#${id}`, true);
    }
    for (const id of ['nav-grok', 'author', 'more', 'play', 'fullscreen', 'like', 'repost', 'media-edit',
      'site-settings', 'post-settings', 'modern-captions', 'modern-settings', 'photo-link', 'modern-photo-link',
      'post-imagine-link', 'title-photo-edit']) {
      await waitForUi(`#${id}`, false);
    }
    assert.equal(await ui.locator('#photo-link img').isVisible(), true);
    assert.equal(await ui.locator('#modern-photo-link img').isVisible(), true);
    await ui.locator('#photo-link img').click({ trial: true });
    await ui.locator('#modern-photo-link img').click({ trial: true });
    const waitForTitle = (selector, title) => ui.waitForFunction(
      ({ selector, title }) => document.querySelector(selector)?.getAttribute('title') === title,
      { selector, title }, { timeout: 5000 }
    );
    await waitForTitle('#author', '');
    await waitForTitle('#like', '');
    await waitForTitle('#title-photo-edit', '');
    assert.equal(await ui.locator('#like').getAttribute('aria-label'), 'Beğen');
    await waitForText(popup, '#total', 10);

    await ui.locator('#media-slot').evaluate(node => { node.append(document.createElement('video')); });
    await waitForUi('#modern-captions', true);
    await waitForUi('#modern-settings', true);
    await waitForUi('#modern-fullscreen', false);
    await waitForText(popup, '#total', 12);

    await worker.evaluate(() => {
      const local = chrome.storage.local;
      const write = local.set;
      local.set = () => {
        local.set = write;
        return Promise.reject(new Error('Simulated storage write failure'));
      };
    });
    await ui.locator('#late-photo').evaluate(node => {
      const link = document.createElement('a');
      link.href = '/fixture/status/789/photo/1';
      link.append(document.createElement('img'));
      node.prepend(link);
    });
    await waitForUi('#title-photo-edit', true);
    await waitForText(popup, '#total', 13);

    await ui.evaluate(() => {
      document.getElementById('layers').append(document.getElementById('overlays').content.cloneNode(true));
    });
    for (const id of ['profile-card', 'legacy-profile', 'repost-tooltip', 'like-tooltip', 'timestamp-tooltip']) {
      await waitForUi(`#${id}`, true);
    }
    await waitForUi('#unrelated-menu', false);
    await waitForUi('#unrelated-status', false);
    await waitForText(popup, '#total', 18);
    assert.equal(await badge(worker), '');
    await ui.locator('#dormant-tooltip').evaluate(node => { node.hidden = false; });
    await waitForUi('#dormant-tooltip', true);
    await waitForText(popup, '#total', 19);

    // A recycled portal with unrelated content must recover its own visibility.
    await ui.locator('#timestamp-tooltip div').evaluate(node => { node.setAttribute('role', 'status'); });
    await waitForUi('#timestamp-tooltip', false);
    await ui.locator('#timestamp-tooltip div').evaluate(node => { node.removeAttribute('role'); });
    await waitForUi('#timestamp-tooltip', true);
    await ui.locator('#author').evaluate(node => { node.title = 'Güncellenen profil bilgisi'; });
    await waitForTitle('#author', '');
    const detachedTitle = await ui.locator('#author').evaluate(async node => {
      const parent = node.parentElement;
      node.remove();
      await new Promise(resolve => setTimeout(resolve, 0));
      const title = node.title;
      parent.prepend(node);
      return title;
    });
    assert.equal(detachedTitle, 'Güncellenen profil bilgisi');
    await waitForTitle('#author', '');
    assert.deepEqual(await readStats(popup), ['19']);
    assert.deepEqual(await popup.locator('.breakdown dd').allTextContents(), ['0', '2', '2', '7', '1', '2', '2', '3', '0', '0', '0', '0']);
    const { stats } = await worker.evaluate(() => chrome.storage.local.get('stats'));
    assert.deepEqual(Object.keys(stats).sort(), ['format', 'totalsByType']);
    assert.equal(await badge(worker), '');
  });
});

test('timeline updates handle reload, back navigation, staged rows and replacement', { timeout: 30000 }, async () => {
  await withExtensionContext(async context => {
    const { popup } = await openPopup(context);
    const feed = await openTimeline(context, 'x.com');
    await waitForText(popup, '#total', 12);
    await waitForText(popup, '[data-counter="ads"]', 12);
    await feed.reload();
    await waitForText(popup, '#total', 24);

    // The app keeps the timeline container and rebuilds its rows on Back.
    await feed.evaluate(() => {
      const timeline = document.querySelector('#legacy');
      const rows = timeline.cloneNode(true);
      for (const row of rows.querySelectorAll('[data-xadblock-hidden]')) row.removeAttribute('data-xadblock-hidden');
      window.addEventListener('popstate', () => timeline.replaceChildren(...rows.childNodes), { once: true });
      history.pushState({}, '', '/fixture/status/200');
      timeline.replaceChildren('Post detail');
    });
    await feed.goBack();
    await waitForHide(feed, '#turkish', true);
    await waitForText(popup, '#total', 27);

    // The fixture's new-posts button stages an ad before revealing the row.
    await feed.evaluate(() => {
      const button = document.createElement('button');
      button.id = 'new-posts';
      button.textContent = 'New posts';
      button.addEventListener('click', () => {
        const row = document.querySelector('#turkish').cloneNode(true);
        row.removeAttribute('data-xadblock-hidden');
        row.id = 'new-post';
        row.style.visibility = 'hidden';
        row.querySelector('a').href = '/fixture/status/301';
        document.querySelector('#legacy').prepend(row);
      }, { once: true });
      document.querySelector('main').prepend(button);
    });
    await feed.locator('#new-posts').click();
    await waitForHide(feed, '#new-post', false);
    assert.deepEqual(await readStats(popup), ['27']);
    await feed.locator('#new-post').evaluate(row => { row.style.visibility = 'visible'; });
    await waitForHide(feed, '#new-post', true);
    await waitForText(popup, '#total', 28);
    await waitForText(popup, '[data-counter="ads"]', 28);

    await feed.locator('#legacy').evaluate(timeline => {
      const replacement = timeline.cloneNode(true);
      for (const row of replacement.querySelectorAll('[data-xadblock-hidden]')) row.removeAttribute('data-xadblock-hidden');
      timeline.replaceWith(replacement);
    });
    await waitForText(popup, '#total', 32);
  });
});

test('media viewer, image discussion and virtual replies hide, restore and count ads', { timeout: 30000 }, async () => {
  await withExtensionContext(async context => {
    const { popup } = await openPopup(context);
    const viewer = await openFixture(context, '/fixture/status/200/photo/1');
    await expectHidden(viewer, ['viewer-ad', 'viewer-wrong-host'], true);
    const viewerVisible = ['viewer', 'open-photo', 'viewer-post', 'reply-box', 'viewer-organic', 'viewer-other-thread'];
    await expectHidden(viewer, viewerVisible, false);
    for (const id of viewerVisible) assert.equal(await viewer.locator(`#${id}`).isVisible(), true);
    assert.equal(await viewer.locator(`[${hiddenAttribute}]`).count(), 2);
    await waitForText(popup, '#total', 2);
    await waitForText(popup, '[data-counter="ads"]', 2);

    // A late link attribute change must re-evaluate the same mounted reply.
    const viewerLink = viewer.locator('#viewer-ad a[href*="sponsor.example"]');
    await viewerLink.evaluate(link => link.setAttribute('href', 'https://store.sponsor.example/app'));
    await waitForHide(viewer, '#viewer-ad', false);
    await viewerLink.evaluate(link => link.setAttribute('href', 'https://store.sponsor.example/app?twclid=fixture'));
    await waitForHide(viewer, '#viewer-ad', true);
    await viewer.evaluate(() => history.replaceState(null, '', '/fixture/status/200'));
    await waitForHide(viewer, '#viewer-ad', false);
    assert.deepEqual(await readStats(popup), ['2']);
    await viewer.evaluate(() => history.replaceState(null, '', '/fixture/status/200/photo/1'));
    await waitForHide(viewer, '#viewer-ad', true);
    await waitForHide(viewer, '#viewer-wrong-host', true);
    await waitForText(popup, '#total', 4);
    await waitForText(popup, '[data-counter="ads"]', 4);

    const imageDiscussion = await openFixture(context, '/fixture/status/300');
    await expectHidden(imageDiscussion, ['image-ad', 'video-card-ad', 'different-image-target'], true);
    const imageDiscussionVisible = ['focal-post', 'organic-image', 'organic-video'];
    await expectHidden(imageDiscussion, imageDiscussionVisible, false);
    for (const id of imageDiscussionVisible) assert.equal(await imageDiscussion.locator(`#${id}`).isVisible(), true);
    assert.equal(await imageDiscussion.locator(`[${hiddenAttribute}]`).count(), 3);
    await waitForText(popup, '#total', 7);
    await waitForText(popup, '[data-counter="ads"]', 7);

    const player = imageDiscussion.locator('#video-card-media');
    await player.locator('video').evaluate(video => video.remove());
    await waitForHide(imageDiscussion, '#video-card-ad', true);
    await imageDiscussion.locator('#video-card-ad a[href*="twclid"]').evaluateAll(links => {
      for (const link of links) link.setAttribute('href', 'https://sponsor.example/video');
    });
    await waitForHide(imageDiscussion, '#video-card-ad', false);
    await imageDiscussion.locator('#video-card-ad a[href*="sponsor.example"]').evaluateAll(links => {
      for (const link of links) link.setAttribute('href', 'https://sponsor.example/video?twclid=fixture');
    });
    await waitForHide(imageDiscussion, '#video-card-ad', true);
    assert.deepEqual(await readStats(popup), ['7']);

    const virtual = await openFixture(context, '/fixture/status/400');
    const waitForReplyGap = gap => virtual.waitForFunction(({ gap, hiddenAttribute }) => {
      const before = document.getElementById('virtual-before');
      const ad = document.getElementById('virtual-ad');
      const after = document.getElementById('virtual-after');
      const hidden = gap === 1;
      return ad.hasAttribute(hiddenAttribute) === hidden &&
        (getComputedStyle(ad.querySelector('article')).display === 'none') === hidden &&
        ad.offsetHeight === gap &&
        after.getBoundingClientRect().top - before.getBoundingClientRect().bottom === gap &&
        document.getElementById('virtual-replies').offsetHeight === 160 + gap;
    }, { gap, hiddenAttribute }, { timeout: 5000 });
    await waitForReplyGap(1);
    assert.equal(await virtual.locator('#virtual-before article').isVisible(), true);
    assert.equal(await virtual.locator('#virtual-after article').isVisible(), true);
    await waitForText(popup, '#total', 8);
    await waitForText(popup, '[data-counter="ads"]', 8);

    const virtualDisclosure = virtual.locator('#virtual-ad [data-ad-disclosure]');
    await virtualDisclosure.evaluate(node => { node.textContent = 'Normal yanıt'; });
    await waitForReplyGap(460);
    await virtualDisclosure.evaluate(node => { node.textContent = 'Reklam'; });
    await waitForReplyGap(1);
    assert.deepEqual(await readStats(popup), ['8']);
  });
});

test('header promoted label is hidden without hiding organic posts that mention reklam', { timeout: 30000 }, async () => {
  await withExtensionContext(async context => {
    const page = await openFixture(context, '/fixture/header-label');
    await waitForHide(page, '#promoted-label-ad', true);
    const organicIds = ['organic-body-reklam', 'organic-name-reklam'];
    await expectHidden(page, organicIds, false);
    for (const id of organicIds) assert.equal(await page.locator(`#${id}`).isVisible(), true);
    assert.equal(await page.locator(`[${hiddenAttribute}]`).count(), 1);

    // The label is only treated as an ad while it remains a tiny author link beside the menu.
    const promoted = page.locator('#promoted-label-ad #fixture-promoted');
    await promoted.evaluate(node => { node.firstChild.data = 'Organic'; });
    await waitForHide(page, '#promoted-label-ad', false);
    await promoted.evaluate(node => { node.firstChild.data = 'Reklam'; });
    await waitForHide(page, '#promoted-label-ad', true);
    await promoted.evaluate(node => { node.setAttribute('href', '/someone-else'); });
    await waitForHide(page, '#promoted-label-ad', false);
    await promoted.evaluate(node => { node.setAttribute('href', '/SavingmyMondays'); });
    await waitForHide(page, '#promoted-label-ad', true);
  });
});

test('media viewer sidebar ads are hidden without conversation lists and restored off media routes', { timeout: 30000 }, async () => {
  await withExtensionContext(async context => {
    const page = await openFixture(context, '/fixture/status/500/photo/1');
    await waitForHide(page, '#viewer-sidebar-ad', true);
    const visibleIds = ['viewer', 'open-photo', 'viewer-sidebar-focal', 'viewer-sidebar-organic',
      'viewer-sidebar-wrong-thread'];
    await expectHidden(page, visibleIds, false);
    for (const id of visibleIds) assert.equal(await page.locator(`#${id}`).isVisible(), true);
    assert.equal(await page.locator(`[${hiddenAttribute}]`).count(), 1);

    await page.evaluate(() => history.replaceState(null, '', '/fixture/status/500'));
    await waitForHide(page, '#viewer-sidebar-ad', false);
    assert.equal(await page.locator('#viewer-sidebar-ad').isVisible(), true);
    await page.evaluate(() => history.replaceState(null, '', '/fixture/status/500/photo/1'));
    await waitForHide(page, '#viewer-sidebar-ad', true);
    const sidebarVisible = ['viewer-sidebar-focal', 'viewer-sidebar-organic', 'viewer-sidebar-wrong-thread'];
    await expectHidden(page, sidebarVisible, false);
    for (const id of sidebarVisible) assert.equal(await page.locator(`#${id}`).isVisible(), true);
    assert.equal(await page.locator(`[${hiddenAttribute}]`).count(), 1);
  });
});

test('popup category toggles restore and re-hide features without recounting', { timeout: 30000 }, async () => {
  await withExtensionContext(async context => {
    const { popup } = await openPopup(context);
    const timeline = await openTimeline(context, 'x.com');
    await waitForHide(timeline, '#turkish', true);
    await waitForText(popup, '#total', 12);
    const adsToggle = popup.locator('[data-feature="ads"]');
    assert.equal(await adsToggle.isChecked(), true);

    await adsToggle.uncheck();
    await expectHidden(timeline, ['turkish', 'article-video-domain-ad'], false);
    await expectHidden(timeline, ['normal', 'article-text-normal'], false);
    await adsToggle.check();
    await expectHidden(timeline, ['turkish', 'article-video-domain-ad'], true);
    await expectHidden(timeline, ['normal', 'article-text-normal'], false);
    assert.deepEqual(await readStats(popup), ['12']);

    const ui = await openFixture(context, '/fixture/ui');
    const uiHidden = 'data-xadblock-ui';
    const waitForUi = (selector, hidden) => ui.waitForFunction(({ selector, hidden, uiHidden }) => {
      const node = document.querySelector(selector);
      return node && node.hasAttribute(uiHidden) === hidden && (getComputedStyle(node).display === 'none') === hidden;
    }, { selector, hidden, uiHidden }, { timeout: 5000 });
    for (const id of ['post-grok', 'icon-grok', 'pip', 'captions', 'video-settings', 'photo-edit', 'image-edit-redirect']) {
      await waitForUi(`#${id}`, true);
    }
    await waitForText(popup, '#total', 22);

    const grokToggle = popup.locator('[data-feature="grok"]');
    const mediaToggle = popup.locator('[data-feature="mediaControls"]');
    await grokToggle.uncheck();
    await waitForUi('#post-grok', false);
    await waitForUi('#icon-grok', false);
    await waitForUi('#pip', true);
    await mediaToggle.uncheck();
    await waitForUi('#pip', false);
    await waitForUi('#photo-edit', false);
    await waitForUi('#captions', false);
    await grokToggle.check();
    await mediaToggle.check();
    await waitForUi('#post-grok', true);
    await waitForUi('#pip', true);
    assert.equal(await popup.locator('[data-counter="grokButtons"]').textContent(), '2');
    assert.equal(await popup.locator('[data-counter="pipButtons"]').textContent(), '1');
    assert.equal(await popup.locator('[data-counter="captionButtons"]').textContent(), '1');
    assert.equal(await popup.locator('[data-counter="videoSettingsButtons"]').textContent(), '1');

    await ui.evaluate(() => {
      document.getElementById('layers').append(document.getElementById('overlays').content.cloneNode(true));
    });
    for (const id of ['profile-card', 'legacy-profile', 'repost-tooltip', 'like-tooltip', 'timestamp-tooltip']) {
      await waitForUi(`#${id}`, true);
    }
    await waitForText(popup, '#total', 28);
    const profileToggle = popup.locator('[data-feature="profileCards"]');
    const tooltipToggle = popup.locator('[data-feature="tooltips"]');
    const profileCount = await popup.locator('[data-counter="profileCards"]').textContent();
    await profileToggle.uncheck();
    await waitForUi('#profile-card', false);
    await waitForUi('#repost-tooltip', true);
    await tooltipToggle.uncheck();
    await waitForUi('#repost-tooltip', false);
    await profileToggle.check();
    await tooltipToggle.check();
    await waitForUi('#profile-card', true);
    await waitForUi('#repost-tooltip', true);
    assert.equal(await popup.locator('[data-counter="profileCards"]').textContent(), profileCount);

    await grokToggle.uncheck();
    await popup.reload();
    await popup.waitForFunction(() => document.querySelector('[data-feature="grok"]')?.checked === false);
    await ui.reload();
    await waitForUi('#post-grok', false);
    await waitForUi('#icon-grok', false);
    await waitForUi('#pip', true);
  });
});

test('sidebar items can be toggled individually and persisted', { timeout: 30000 }, async () => {
  await withExtensionContext(async context => {
    const { worker, popup } = await openPopup(context);
    const page = await openFixture(context, '/fixture/sidebar');
    assert.equal(await page.locator('[data-xadblock-ui]').count(), 0);
    assert.equal(await page.locator('#x-logo').isVisible(), true);
    assert.equal(await page.locator('#account-menu').isVisible(), true);

    await openPopupSection(popup, 'section-sidebar');
    const sidebarInput = id => popup.locator(`[data-sidebar-item="${id}"]`);
    for (const id of ['home', 'explore', 'profile', 'more', 'compose']) {
      assert.equal(await sidebarInput(id).isChecked(), true);
      await sidebarInput(id).uncheck();
    }
    for (const selector of ['#nav-home', '#nav-explore', '#nav-profile', '#nav-more', '#sidebar-compose-post']) {
      await waitForUi(page, selector, true);
    }
    for (const selector of ['#nav-notifications', '#nav-grok', '#nav-creator-studio', '#nav-articles',
      '#nav-premium', '#x-logo', '#account-menu', '#feed-home-link', '#feed-explore-link',
      '#feed-profile-link', '#normal-post']) {
      assert.equal(await page.locator(selector).isVisible(), true);
    }
    await waitForText(popup, '[data-counter="sidebarItems"]', '5');

    await sidebarInput('home').check();
    await waitForUi(page, '#nav-home', false);
    await sidebarInput('home').uncheck();
    await waitForUi(page, '#nav-home', true);
    assert.equal(await popup.locator('[data-counter="sidebarItems"]').textContent(), '5');

    await popup.reload();
    await popup.waitForFunction(() => document.querySelector('[data-sidebar-item="home"]')?.checked === false);
    await page.reload();
    await waitForUi(page, '#nav-home', true);
    await waitForUi(page, '#nav-explore', true);
    await waitForUi(page, '#nav-profile', true);

    await openPopupSection(popup, 'section-data');
    await popup.locator('#export-settings').click();
    const exported = JSON.parse(await popup.locator('#settings-json').inputValue());
    assert.equal(exported.version, 4);
    assert.equal(exported.sidebar.home, false);
    assert.equal(exported.sidebar.explore, false);
    assert.equal(exported.features.ads, true);

    await popup.locator('#settings-json').fill(JSON.stringify({
      version: 3,
      features: { ads: true },
      sidebar: { home: true, explore: true, notifications: false }
    }));
    await popup.locator('#import-settings').click();
    await popup.waitForFunction(() => document.querySelector('[data-sidebar-item="home"]')?.checked === true);
    await waitForUi(page, '#nav-home', false);
    await waitForUi(page, '#nav-notifications', true);
    await waitForUi(page, '#nav-explore', false);
    const { settings } = await worker.evaluate(() => chrome.storage.local.get('settings'));
    assert.equal(settings.version, 4);
    assert.equal(settings.sidebar.home, true);
    assert.equal(settings.sidebar.notifications, false);
  });
});

test('right sidebar sections can be toggled individually', { timeout: 30000 }, async () => {
  await withExtensionContext(async context => {
    const { popup } = await openPopup(context);
    const page = await openFixture(context, '/fixture/right-sidebar');
    assert.equal(await page.locator('[data-xadblock-ui]').count(), 0);
    for (const selector of ['#premium-promo', '#live-section', '#trends-section', '#who-section',
      '#footer-nav', '#search-form', '#normal-post', '#feed-premium-link']) {
      assert.equal(await page.locator(selector).isVisible(), true);
    }

    await openPopupSection(popup, 'section-right-sidebar');
    const input = id => popup.locator(`[data-right-sidebar-item="${id}"]`);
    for (const id of ['trends', 'whoToFollow', 'premium', 'live', 'footer']) {
      assert.equal(await input(id).isChecked(), true);
      await input(id).uncheck();
    }
    for (const selector of ['#trends-section', '#who-section', '#premium-promo', '#live-section', '#footer-nav']) {
      await waitForUi(page, selector, true);
    }
    for (const selector of ['#search-form', '#normal-post', '#feed-premium-link']) {
      assert.equal(await page.locator(selector).isVisible(), true);
    }
    await waitForText(popup, '[data-counter="rightSidebarItems"]', '5');

    await input('trends').check();
    await waitForUi(page, '#trends-section', false);
    await input('trends').uncheck();
    await waitForUi(page, '#trends-section', true);
    assert.equal(await popup.locator('[data-counter="rightSidebarItems"]').textContent(), '5');
  });
});

test('timeline filters hide reposts and replies only when enabled', { timeout: 30000 }, async () => {
  await withExtensionContext(async context => {
    const { popup } = await openPopup(context);
    const page = await openFixture(context, '/fixture/timeline-filters');
    await expectHidden(page, ['normal-post', 'repost-post', 'reply-post'], false);
    await openPopupSection(popup, 'section-timeline');
    const repost = popup.locator('[data-timeline-filter="hideReposts"]');
    const reply = popup.locator('[data-timeline-filter="hideReplies"]');
    assert.equal(await repost.isChecked(), false);
    assert.equal(await reply.isChecked(), false);

    await repost.check();
    await waitForHide(page, '#repost-post', true);
    await expectHidden(page, ['normal-post', 'reply-post'], false);
    await reply.check();
    await waitForHide(page, '#reply-post', true);
    await waitForText(popup, '[data-counter="timelineFilters"]', '2');

    await repost.uncheck();
    await waitForHide(page, '#repost-post', false);
    await reply.uncheck();
    await waitForHide(page, '#reply-post', false);
    await expectHidden(page, ['normal-post', 'repost-post', 'reply-post'], false);
    assert.equal(await popup.locator('[data-counter="timelineFilters"]').textContent(), '2');
  });
});

test('word and account filters hide matching posts and restore when cleared', { timeout: 30000 }, async () => {
  await withExtensionContext(async context => {
    const { popup } = await openPopup(context);
    const page = await openFixture(context, '/fixture/muted-filters');
    const allPosts = ['post-normal', 'post-reklam', 'post-istanbul', 'post-test', 'post-testing',
      'post-target', 'post-special', 'post-quote'];
    await expectHidden(page, allPosts, false);
    await openPopupSection(popup, 'section-muted');

    const words = popup.locator('#muted-words');
    const accounts = popup.locator('#muted-accounts');
    const enabled = popup.locator('[data-filter-option="enabled"]');
    const whole = popup.locator('[data-filter-option="wholeWord"]');
    assert.equal(await enabled.isChecked(), true);
    assert.equal(await whole.isChecked(), false);
    assert.equal(await words.inputValue(), '');
    assert.equal(await accounts.inputValue(), '');

    const save = async (locator, value) => {
      await locator.fill(value);
      await locator.evaluate(node => node.dispatchEvent(new Event('change', { bubbles: true })));
    };

    await save(words, 'reklam\nİSTANBUL\nyasaklıkelime');
    await waitForHide(page, '#post-reklam', true);
    await waitForHide(page, '#post-istanbul', true);
    await expectHidden(page, ['post-normal', 'post-quote', 'post-test', 'post-special', 'post-target'], false);
    await waitForText(popup, '[data-counter="filters"]', '2');

    await save(words, 'test');
    await waitForHide(page, '#post-test', true);
    await waitForHide(page, '#post-testing', true);
    await waitForText(popup, '[data-counter="filters"]', '4');
    await whole.check();
    await waitForHide(page, '#post-testing', false);
    await waitForHide(page, '#post-test', true);
    await whole.uncheck();
    await waitForHide(page, '#post-testing', true);
    assert.equal(await popup.locator('[data-counter="filters"]').textContent(), '4');

    await save(words, 'C++\n[özel]');
    await waitForHide(page, '#post-special', true);
    await expectHidden(page, ['post-test', 'post-testing', 'post-reklam', 'post-istanbul'], false);
    await save(words, '');
    await expectHidden(page, ['post-special', 'post-test', 'post-testing', 'post-reklam', 'post-istanbul'], false);

    await save(accounts, 'https://x.com/TargetUser/');
    await waitForHide(page, '#post-target', true);
    await expectHidden(page, ['post-normal', 'post-special', 'post-quote'], false);
    await save(accounts, '');
    await waitForHide(page, '#post-target', false);

    await save(words, 'reklam');
    await waitForHide(page, '#post-reklam', true);
    await enabled.uncheck();
    await waitForHide(page, '#post-reklam', false);
    await enabled.check();
    await waitForHide(page, '#post-reklam', true);
    await save(words, '');
    await expectHidden(page, allPosts, false);
  });
});

test('smoke: all feature toggles can be disabled and re-enabled together', { timeout: 30000 }, async () => {
  await withExtensionContext(async context => {
    const { popup } = await openPopup(context);
    const timeline = await openTimeline(context, 'x.com');
    const ui = await openFixture(context, '/fixture/ui');
    const sidebar = await openFixture(context, '/fixture/sidebar');
    const rightSidebar = await openFixture(context, '/fixture/right-sidebar');
    const timelineFilters = await openFixture(context, '/fixture/timeline-filters');
    const muted = await openFixture(context, '/fixture/muted-filters');
    await waitForHide(timeline, '#turkish', true);
    await waitForUi(ui, '#post-grok', true);
    await waitForUi(ui, '#pip', true);
    await openPopupSection(popup, 'section-data');

    const allOff = {
      version: 4,
      features: { ads: false, grok: false, profileCards: false, tooltips: false, mediaControls: false },
      sidebar: {
        home: true, explore: true, notifications: true, follow: true, chat: true, calls: true,
        grok: true, history: true, creatorStudio: true, articles: true, premium: true, profile: true,
        more: true, compose: true
      },
      rightSidebar: { trends: true, whoToFollow: true, premium: true, live: true, footer: true },
      timeline: { hideReposts: false, hideReplies: false },
      filters: { enabled: false, wholeWord: false, mutedWords: [], mutedAccounts: [] }
    };
    await popup.locator('#settings-json').fill(JSON.stringify(allOff));
    await popup.locator('#import-settings').click();
    await waitForHide(timeline, '#turkish', false);
    await waitForUi(ui, '#post-grok', false);
    await waitForUi(ui, '#pip', false);
    for (const page of [sidebar, rightSidebar, timelineFilters, muted]) {
      assert.equal(await page.locator('[data-xadblock-hidden], [data-xadblock-ui]').count(), 0);
    }

    const allOn = {
      version: 4,
      features: { ads: true, grok: true, profileCards: true, tooltips: true, mediaControls: true },
      sidebar: {
        home: false, explore: false, notifications: false, follow: false, chat: false, calls: false,
        grok: false, history: false, creatorStudio: false, articles: false, premium: false, profile: false,
        more: false, compose: false
      },
      rightSidebar: { trends: false, whoToFollow: false, premium: false, live: false, footer: false },
      timeline: { hideReposts: true, hideReplies: true },
      filters: { enabled: true, wholeWord: false, mutedWords: ['reklam'], mutedAccounts: ['https://x.com/TargetUser'] }
    };
    await popup.locator('#settings-json').fill(JSON.stringify(allOn));
    await popup.locator('#import-settings').click();
    await waitForHide(timeline, '#turkish', true);
    await waitForUi(ui, '#post-grok', true);
    await waitForUi(ui, '#pip', true);
    await waitForUi(sidebar, '#nav-home', true);
    await waitForUi(sidebar, '#sidebar-compose-post', true);
    assert.equal(await sidebar.locator('#x-logo').isVisible(), true);
    await waitForUi(rightSidebar, '#trends-section', true);
    await waitForUi(rightSidebar, '#who-section', true);
    await waitForUi(rightSidebar, '#premium-promo', true);
    await waitForUi(rightSidebar, '#live-section', true);
    await waitForUi(rightSidebar, '#footer-nav', true);
    assert.equal(await rightSidebar.locator('#search-form').isVisible(), true);
    await waitForHide(timelineFilters, '#repost-post', true);
    await waitForHide(timelineFilters, '#reply-post', true);
    await waitForHide(timelineFilters, '#normal-post', false);
    await waitForHide(muted, '#post-reklam', true);
    await waitForHide(muted, '#post-target', true);
    await waitForHide(muted, '#post-normal', false);
    assert.equal(await popup.locator('.breakdown dd').count(), 12);
  });
});

test('popup resets counters and exports or imports settings safely', { timeout: 30000 }, async () => {
  await withExtensionContext(async context => {
    const { worker, popup } = await openPopup(context);
    const timeline = await openTimeline(context, 'x.com');
    await waitForHide(timeline, '#turkish', true);
    await waitForText(popup, '#total', 12);
    await openPopupSection(popup, 'section-data');

    const adsToggle = popup.locator('[data-feature="ads"]');
    await adsToggle.uncheck();
    await waitForHide(timeline, '#turkish', false);
    await popup.locator('#export-settings').click();
    const exported = await popup.locator('#settings-json').inputValue();
    assert.equal(JSON.parse(exported).features.ads, false);
    assert.equal(await popup.locator('#settings-status').isVisible(), true);

    await popup.locator('#settings-json').fill(JSON.stringify({ version: 1, features: { ads: true } }));
    await popup.locator('#import-settings').click();
    await popup.waitForFunction(() => document.querySelector('[data-feature="ads"]')?.checked === true);
    await waitForHide(timeline, '#turkish', true);
    assert.match(await popup.locator('#settings-status').textContent(), /Settings imported|Ayarlar içe aktarıldı/);

    await popup.locator('#settings-json').fill('{bad json');
    await popup.locator('#import-settings').click();
    await popup.waitForFunction(() => document.querySelector('#settings-status')?.classList.contains('error'));
    assert.equal(await adsToggle.isChecked(), true);
    await waitForHide(timeline, '#turkish', true);

    await popup.locator('#reset-stats').click();
    assert.match(await popup.locator('#reset-stats').textContent(), /Click again|tekrar tıkla/i);
    assert.deepEqual(await readStats(popup), ['12']);
    await popup.locator('#reset-stats').click();
    await waitForText(popup, '#total', '0');
    assert.deepEqual(await popup.locator('.breakdown dd').allTextContents(), Array(12).fill('0'));
    assert.equal(await adsToggle.isChecked(), true);
    const { stats } = await worker.evaluate(() => chrome.storage.local.get('stats'));
    assert.equal(stats.totalsByType.ads, 0);
    const { settings } = await worker.evaluate(() => chrome.storage.local.get('settings'));
    assert.equal(settings.features.ads, true);
  });
});
