'use strict';

const xMutedFilters = (() => {
  const { hideTarget, articleStatus } = xPostContext;
  let cacheKey = '';
  let cachedMatcher = null;
  let hasCache = false;

  function fold(text) {
    return String(text ?? '')
      .replace(/İ/g, 'i')
      .replace(/I/g, 'i')
      .replace(/ı/g, 'i')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  function escapeRegex(text) {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function normalizeAccount(value) {
    const raw = String(value ?? '').trim();
    if (!raw) return '';
    const cleaned = raw
      .replace(/^(?:https?:\/\/)?(?:www\.)?(?:x\.com|twitter\.com)\//i, '')
      .replace(/^@/, '')
      .replace(/^\/+/, '');
    const handle = cleaned.split(/[/?#]/)[0];
    return /^[a-z0-9_]{1,15}$/i.test(handle) ? handle.toLowerCase() : '';
  }

  function authorHandle(context) {
    const author = context.author;
    if (!author) return null;
    for (const link of author.querySelectorAll('a[href]')) {
      const handle = xAdapter.parseProfileHandle(link.getAttribute('href'));
      if (handle) return handle.toLowerCase();
    }
    const match = /@([a-z0-9_]{1,15})/i.exec(xAdapter.normalizeLabel(author.textContent || ''));
    return match ? match[1].toLowerCase() : null;
  }

  function buildMatcher(filters) {
    if (!filters || filters.enabled === false) return null;
    const wholeWord = Boolean(filters.wholeWord);
    const words = [...new Set((filters.mutedWords || []).map(fold).filter(Boolean))];
    const accounts = [...new Set((filters.mutedAccounts || []).map(normalizeAccount).filter(Boolean))];
    if (!words.length && !accounts.length) return null;
    const patterns = wholeWord
      ? words.map(word => new RegExp(`(?<![\\p{L}\\p{N}_])${escapeRegex(word)}(?![\\p{L}\\p{N}_])`, 'u'))
      : null;
    return {
      matches(context) {
        const author = authorHandle(context);
        if (author && accounts.includes(author)) return true;
        if (!words.length) return false;
        const rawText = context.text?.textContent || '';
        if (!rawText) return false;
        const text = fold(rawText);
        if (wholeWord) return patterns.some(pattern => pattern.test(text));
        return words.some(word => text.includes(word));
      }
    };
  }

  function currentMatcher() {
    const filters = xSettings.getFilters();
    const key = JSON.stringify(filters);
    if (!hasCache || key !== cacheKey) {
      cacheKey = key;
      cachedMatcher = buildMatcher(filters);
      hasCache = true;
    }
    return cachedMatcher;
  }

  function inspect(context) {
    const matcher = currentMatcher();
    if (!matcher || !matcher.matches(context)) return null;
    const status = context.status || articleStatus(context.article);
    return { target: hideTarget(context), id: status?.id ?? null, feed: context.feed };
  }

  xFeatureRegistry.register({
    id: 'mutedFilters',
    kind: 'post',
    counterTypes: ['filters'],
    inspect
  });

  return { fold, normalizeAccount, buildMatcher };
})();
