'use strict';

// Normalizes the different X post layouts into one post context model.
const xPostContext = (() => {
  const { selectors } = xAdapter;

  function metadataPath(node, boundary, allowedLink = null) {
    for (let element = node; element && element !== boundary; element = element.parentElement) {
      if (element.matches(selectors.postBoundary)) return false;
      if (element !== allowedLink && element.matches('a, button, [role="button"]')) return false;
      if (element !== node && element.matches(selectors.contentBranch)) return false;
    }
    return Boolean(boundary?.contains(node));
  }

  function mediaConversation(article, dialog) {
    const postId = xAdapter.parseMediaPostId(location.pathname);
    if (!postId) return null;
    const feed = article.closest(selectors.conversation);
    if (!feed) return { feed: null, postId };
    if (!dialog.contains(feed)) return null;
    const conversationId = `urt:conversation:${postId}`;
    if (feed.id !== conversationId && !feed.id.startsWith(`${conversationId}:`)) return null;
    return { feed, postId };
  }

  function ownLookup(article, selector) {
    const excluded = `${selectors.quote}, ${selectors.card}`;
    for (const node of article.querySelectorAll(selector)) {
      if (!node.closest(excluded)) return node;
    }
    return null;
  }

  function withModel(context) {
    const { article, row, modern } = context;
    const lookup = selector => ownLookup(article, selector);
    Object.defineProperties(context, {
      author: { enumerable: true, get: () => lookup(selectors.author) },
      text: { enumerable: true, get: () => lookup(selectors.text) },
      attachments: { enumerable: true, get: () => lookup(selectors.attachments) },
      quote: { enumerable: true, get: () => lookup(selectors.quote) },
      card: { enumerable: true, get: () => lookup(selectors.card) }
    });
    context.feed = modern
      ? row.parentElement
      : row.closest('section, [role="feed"]') || row.parentElement;
    return context;
  }

  function postContext(article) {
    const dialog = article.closest(selectors.mediaDialog);
    const viewer = dialog ? mediaConversation(article, dialog) : null;
    if (dialog && !viewer) return null;
    const stop = viewer?.feed || dialog;
    for (let node = article.parentElement; node && node !== stop; node = node.parentElement) {
      if (!node.matches(selectors.postBoundary)) continue;
      if (dialog && !viewer?.feed && node.matches('aside')) continue;
      return null;
    }
    const parent = article.parentElement;
    const shell = parent?.matches(selectors.statusShell) ? parent : null;
    const validRow = row => row && (!dialog || dialog.contains(row)) && (!viewer?.feed || viewer.feed.contains(row));
    const modern = article.closest(selectors.modernRow);
    const row = validRow(modern) ? modern : (dialog && validRow(shell) ? shell : null);
    if (row) {
      const status = xAdapter.parseStatus(shell?.getAttribute('data-href')) || articleStatus(article);
      if (status && status.id !== viewer?.postId) {
        return withModel({ article, row, shell, status, modern: true, mediaReply: Boolean(viewer) });
      }
    }

    if (viewer) return null;
    const cell = article.closest(selectors.legacyCell);
    if (!article.matches(selectors.legacyPost) || !cell) return null;
    return withModel({ article, row: cell, shell: null, status: null, modern: false, mediaReply: false });
  }

  function articleStatus(article) {
    let status = null;
    for (const time of article.querySelectorAll('a[href] time')) {
      const link = time.closest('a[href]');
      if (!metadataPath(time, article, link)) continue;
      const match = xAdapter.parseStatus(link.getAttribute('href'));
      if (!match) continue;
      if (status && status.id !== match.id) return null;
      status = match;
    }
    if (status) return status;

    for (const link of article.querySelectorAll('[role="group"] a[href$="/analytics"]')) {
      const group = link.closest('[role="group"]');
      if (!metadataPath(group.parentElement, article)) continue;
      const match = xAdapter.parseStatus(link.getAttribute('href').slice(0, -'/analytics'.length));
      if (!match) continue;
      if (status && status.id !== match.id) return null;
      status = match;
    }
    return status;
  }

  function hideTarget({ article, row, shell }) {
    if (!row?.contains(article)) return article;
    for (let branch = article; branch !== row; branch = branch.parentElement) {
      const parent = branch.parentElement;
      for (const sibling of parent.children) {
        if (sibling === branch) continue;
        const postOverlay = parent === shell && sibling.matches('a[aria-hidden="true"][tabindex="-1"]') &&
          sibling.getAttribute('href') === shell.getAttribute('data-href') && !sibling.hasChildNodes();
        if (!postOverlay) return article;
      }
      for (const child of parent.childNodes) {
        if (child.nodeType === Node.TEXT_NODE && child.textContent.trim()) return article;
      }
    }
    return row;
  }

  return {
    metadataPath,
    postContext,
    articleStatus,
    hideTarget,
    mediaReplyRegions: () => document.querySelectorAll(selectors.mediaDialog)
  };
})();
