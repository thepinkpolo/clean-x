'use strict';

const xAdblockNativeTooltips = (() => {
  const candidates = new Set();
  const originals = new Map();
  const counted = new WeakSet();

  function collect(element, subtree) {
    if (!element) return;
    if (element.hasAttribute('title') || originals.has(element)) candidates.add(element);
    if (subtree) element.querySelectorAll('[title]').forEach(node => candidates.add(node));
  }

  function changed(element, oldValue) {
    if (element.getAttribute('title') === '') {
      // An empty-to-empty write is from X. It replaces the saved title.
      if (oldValue === '') originals.delete(element);
      return;
    }
    candidates.add(element);
  }

  function getTitle(element) {
    const title = element.getAttribute('title');
    return title === '' ? originals.get(element) : title;
  }

  function restore(element, title) {
    if (element.getAttribute('title') === '') element.setAttribute('title', title);
    originals.delete(element);
  }

  function hide() {
    let count = 0;
    for (const element of candidates) {
      if (!element.isConnected || element.ownerDocument !== document) {
        if (originals.has(element)) restore(element, originals.get(element));
        continue;
      }
      if (!(element instanceof HTMLElement) || element.matches('head, head *, iframe, link, script, style')) continue;
      const title = element.getAttribute('title');
      if (title === null) originals.delete(element);
      if (!title) continue;
      if (element.closest('[data-xadblock-hidden], [data-xadblock-ui]')) continue;
      originals.set(element, title);
      // An empty title also prevents inheritance from an ancestor.
      element.setAttribute('title', '');
      if (!counted.has(element)) {
        counted.add(element);
        count++;
      }
    }
    candidates.clear();
    return count;
  }

  return { collect, changed, getTitle, hide, get pending() { return candidates.size > 0; } };
})();
