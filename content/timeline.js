'use strict';

(() => {
  const hiddenAttribute = 'data-xadblock-hidden';
  const uiAttribute = 'data-xadblock-ui';
  const { selectors, ui, watchedAttributes } = xAdapter;
  const { rowSelector, headerMarker } = selectors;
  const { postActionsClass, photo, player } = ui;
  const nativeTooltips = xAdblockNativeTooltips;
  const uiSelector = `${xFeatureRegistry.uiSelector()}, [${uiAttribute}]`;
  const candidates = new Set();
  const uiCandidates = new Set();
  const hidden = new Map();
  const hiddenUi = new Map();
  const deferredAds = new Set();
  const deferredUi = new Set();
  let countedFeeds = new WeakMap();
  let countedAnonymous = new WeakSet();
  const countedUi = new WeakMap();
  let pathname = location.pathname;
  let scheduled = false;

  function syncView() {
    if (pathname === location.pathname) return;
    pathname = location.pathname;
    countedFeeds = new WeakMap();
    countedAnonymous = new WeakSet();
    for (const region of xPostContext.mediaReplyRegions()) collectArticles(region, true);
    schedule();
  }

  function adVisible(article) {
    return article.getClientRects().length > 0 && getComputedStyle(article).visibility === 'visible';
  }

  const sizeObserver = new ResizeObserver(entries => {
    for (const { target } of entries) {
      if (deferredAds.has(target) && adVisible(target)) candidates.add(target);
    }
    schedule();
  });

  function stopWaitingForAd(article) {
    if (deferredAds.delete(article)) sizeObserver.unobserve(article);
  }

  function collectDeferred(element) {
    for (const article of deferredAds) {
      if (element.contains(article) || article.contains(element)) candidates.add(article);
    }
    for (const item of deferredUi) {
      if (element.contains(item) || item.contains(element)) uiCandidates.add(item);
    }
  }

  function collectArticles(element, includeDescendants) {
    if (!element) return;
    const article = element.closest('article');
    if (article) {
      // A mutation inside quoted content can invalidate the outer post's evidence.
      for (let post = article; post; post = post.parentElement?.closest('article')) {
        candidates.add(post);
      }
    } else {
      const row = element.closest(rowSelector);
      row?.querySelectorAll('article').forEach(post => candidates.add(post));
    }
    if (includeDescendants) {
      element.querySelectorAll('article').forEach(post => candidates.add(post));
    }
  }

  function collectUi(element, includeDescendants) {
    if (!element) return;
    for (let item = element.closest(uiSelector); item; item = item.parentElement?.closest(uiSelector)) {
      uiCandidates.add(item);
    }
    if (includeDescendants) {
      element.querySelectorAll(uiSelector).forEach(item => uiCandidates.add(item));
    }
  }

  function handleTitleChange(element, oldValue) {
    nativeTooltips.changed(element, oldValue);
    if (element.getAttribute('title') !== '' || oldValue === '') collectUi(element, false);
  }

  function handleClassChange(element, oldValue) {
    const previous = oldValue?.split(/\s+/) || [];
    if (element.classList.contains(headerMarker) || previous.includes(headerMarker)) {
      collectArticles(element, true);
    }
    if (element.classList.contains(postActionsClass) || previous.includes(postActionsClass)) {
      collectUi(element, true);
    }
  }

  function collectNodeChange(node, element) {
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    collectArticles(node, true);
    collectUi(node, true);
    nativeTooltips.collect(node, true);
    if (node.matches('video') || node.querySelector('video')) {
      collectUi(element?.closest(`${player}, article, [role="dialog"]`), true);
    }
    if (node.matches(photo) || node.querySelector(photo)) {
      collectUi(element?.closest('article, [aria-modal="true"]'), true);
    }
  }

  function collectChildListChanges(record, element) {
    for (const node of [...record.addedNodes, ...record.removedNodes]) {
      collectNodeChange(node, element);
    }
  }

  const observer = new MutationObserver(records => {
    for (const record of records) {
      const element = record.target.nodeType === Node.ELEMENT_NODE ? record.target : record.target.parentElement;
      if (record.attributeName === 'title') {
        handleTitleChange(element, record.oldValue);
        continue;
      }
      if (record.attributeName === 'style' || record.attributeName === 'class') collectDeferred(element);
      if (record.attributeName === 'style') continue;
      if (record.attributeName === 'class') {
        handleClassChange(element, record.oldValue);
        continue;
      }
      const subtree = record.type === 'attributes';
      if (watchedAttributes.ads.includes(record.attributeName) || record.type !== 'attributes') {
        collectArticles(element, subtree);
      }
      collectUi(element, subtree);
      if (record.type === 'childList') collectChildListChanges(record, element);
    }
    schedule();
  });

  function schedule() {
    if (scheduled || (!candidates.size && !uiCandidates.size && !nativeTooltips.pending)) return;
    scheduled = true;
    queueMicrotask(flush);
  }

  function rememberId(feeds, feed, id) {
    let ids = feeds.get(feed);
    if (!ids) {
      ids = new Set();
      feeds.set(feed, ids);
    }
    if (ids.has(id)) return false;
    ids.add(id);
    return true;
  }

  function hideAds(counts) {
    const pending = [];
    for (const article of candidates) {
      const previous = hidden.get(article);
      const match = article.isConnected ? xFeatureRegistry.inspectPost(article) : null;
      if (previous && previous.target === match?.target && previous.id === match.id &&
          previous.feed === match.feed && previous.target.hasAttribute(hiddenAttribute)) continue;
      if (previous) {
        previous.target.removeAttribute(hiddenAttribute);
        hidden.delete(article);
        if (article.isConnected) {
          collectUi(article, true);
          nativeTooltips.collect(article, true);
        }
      }
      if (!match) {
        stopWaitingForAd(article);
      } else if (adVisible(article)) {
        stopWaitingForAd(article);
        pending.push({ article, ...match });
      } else if (!deferredAds.has(article)) {
        deferredAds.add(article);
        sizeObserver.observe(article);
      }
    }
    candidates.clear();

    if (!pending.length) return;

    // A route change can retain part of the previous view. Those connected
    // ads still represent the same hide, even if another copy is inserted.
    const activeIds = new WeakMap();
    for (const [article, { feed, id, target }] of hidden) {
      if (id && article.isConnected && target.hasAttribute(hiddenAttribute)) rememberId(activeIds, feed, id);
    }
    for (const { article, target, id, feed } of pending) {
      target.setAttribute(hiddenAttribute, '1');
      hidden.set(article, { target, id, feed });
    }

    const countedByKind = {};
    for (const { article, target, id, feed, kind } of pending) {
      if (getComputedStyle(target).display !== 'none' && getComputedStyle(article).display !== 'none') {
        target.removeAttribute(hiddenAttribute);
        hidden.delete(article);
        continue;
      }
      if (id) {
        if (activeIds.get(feed)?.has(id) || !rememberId(countedFeeds, feed, id)) continue;
      } else {
        if (countedAnonymous.has(article)) continue;
        countedAnonymous.add(article);
      }
      const counter = kind || 'ads';
      countedByKind[counter] = (countedByKind[counter] || 0) + 1;
    }
    for (const [counter, amount] of Object.entries(countedByKind)) {
      counts[counter] = (counts[counter] || 0) + amount;
    }
  }

  function hideUi(counts) {
    const pending = [];
    for (const element of uiCandidates) {
      deferredUi.delete(element);
      const previous = hiddenUi.get(element);
      const kind = element.isConnected && xFeatureRegistry.uiKind(element, nativeTooltips.getTitle);
      if (previous && previous === kind && countedUi.get(element)?.has(kind)) continue;
      if (previous) {
        element.removeAttribute(uiAttribute);
        hiddenUi.delete(element);
        nativeTooltips.collect(element, true);
      }
      if (kind && !element.closest(`[${hiddenAttribute}="1"]`)) pending.push({ element, kind });
    }
    uiCandidates.clear();

    for (const item of pending) {
      const { element, kind } = item;
      const control = kind.endsWith('Buttons');
      item.countable = control || (
        !element.closest('[hidden], [data-closed]') && Boolean(element.getClientRects().length)
      );
    }
    for (const { element, kind } of pending) {
      element.setAttribute(uiAttribute, '1');
      hiddenUi.set(element, kind);
    }
    for (const item of pending) {
      const { element, kind } = item;
      if (getComputedStyle(element).display !== 'none') {
        element.removeAttribute(uiAttribute);
        hiddenUi.delete(element);
        continue;
      }
      if (!item.countable || element.parentElement?.closest(`[${uiAttribute}="1"]`) ||
          countedUi.get(element)?.has(kind)) {
        if (!item.countable) deferredUi.add(element);
        continue;
      }
      const counted = countedUi.get(element) || new Set();
      counted.add(kind);
      countedUi.set(element, counted);
      counts[kind] = (counts[kind] || 0) + 1;
    }
  }

  async function recordHides(counts) {
    try {
      const result = await chrome.runtime.sendMessage({ type: 'recordHides', counts });
      // Only retry an explicit failed write. A missing reply may follow a commit.
      if (result?.ok === false) await chrome.runtime.sendMessage({ type: 'recordHides', counts });
    } catch {
      // The extension may have been unloaded while this document is open.
    }
  }

  function flush() {
    syncView();
    scheduled = false;
    const counts = {};
    hideAds(counts);
    hideUi(counts);
    const native = nativeTooltips.hide();
    if (native) counts.tooltips = (counts.tooltips || 0) + native;
    if (Object.keys(counts).length) recordHides(counts);
  }

  function scan() {
    const root = document.documentElement;
    collectArticles(root, true);
    collectUi(root, true);
    nativeTooltips.collect(root, true);
    schedule();
  }

  async function start() {
    await xSettings.load();
    xSettings.init();
    xSettings.subscribe(() => scan());
    observer.observe(document.documentElement, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeOldValue: true,
      attributeFilter: [...new Set([...watchedAttributes.ads, ...watchedAttributes.ui, 'title', 'style'])]
    });
    scan();
  }

  window.navigation?.addEventListener('currententrychange', syncView);
  window.addEventListener('popstate', syncView);
  window.addEventListener('pageshow', event => {
    if (event.persisted) scan();
  });
  if (document.prerendering) document.addEventListener('prerenderingchange', start, { once: true });
  else start();
})();
