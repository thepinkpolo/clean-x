'use strict';

const xAdblockRules = (() => {
  const legacyCell = '[data-testid="cellInnerDiv"]';
  const legacyPost = 'article[data-testid="tweet"]';
  const placement = '[data-testid="placementTracking"]';
  const mediaDialog = ':is([role="dialog"], [aria-modal="true"])';
  const conversation = '[id^="urt:conversation:"]';
  const modernRow = `:is(main, [role="main"], ${mediaDialog}) :is(ul, ol, [role="list"]) > :is(li, [role="listitem"])`;
  const statusShell = 'div:is([role="link"], [role="article"])[data-href]';
  const disclosure = '[data-ad-disclosure]';
  const headerMarker = 'group-has-[[data-ad-disclosure]]/post:hidden';
  const userContent = [
    '[data-testid="tweetText"]', '[data-testid="User-Name"]', '[data-testid="UserName"]',
    '[data-testid="UserDescription"]', '[data-testid="UserCell"]', '[data-post-avatar]',
    '[data-testid="socialContext"]', '[data-testid="quoteTweet"]', '[data-testid="card.wrapper"]',
    '[data-testid="tweetPhoto"]', '[data-testid="videoPlayer"]', '[data-testid="altText"]',
    '[data-testid="hoverCardParent"]', '[data-testid="sidebarColumn"]', '[data-engagement-action]',
    '[data-slot="embedded-tweet-frame"]', '[id$="-author"]', '[id$="-text"]',
    '[role="group"]', '[role="dialog"]', '[role="tooltip"]', '[role="menu"]',
    'aside', 'nav', 'blockquote', 'figure', 'figcaption', 'video', '[contenteditable]', '[aria-hidden="true"]',
    '[hidden]', '[role="img"]'
  ].join(', ');
  const postBoundary = `article, ${userContent}`;
  const contentBranch = '[role="link"], [role="article"], [data-href], [dir="auto"], [lang]';
  const statusPath = /^(?:https:\/\/(?:x\.com|twitter\.com))?\/(?<handle>[a-z0-9_]{1,15})\/status\/(?<id>\d{1,25})\/?$/i;
  const mediaPath = /^\/(?:(?<handle>[a-z0-9_]{1,15})|i\/web)\/status\/(?<id>\d{1,25})\/(?:photo|video)\/[1-9]\d*\/?$/i;
  const simpleLabel = /^(?:ad|promoted|reklam)$/i;
  const domainPart = '(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])';
  const englishDomain = new RegExp(`^ad from (?<domain>${domainPart})$`, 'i');
  const turkishDomain = new RegExp(`^(?<domain>${domainPart}) adresinden reklam$`, 'i');
  const legacyAdIcons = 'svg path[d^="M20.75 2H3.25A2.25 2.25"], svg path[d^="M21 5.61a10"]';
  const adLinks = 'a[href*="twclid"]';

  function parseStatus(href) {
    const match = statusPath.exec(href || '');
    return match ? { handle: match.groups.handle, id: match.groups.id } : null;
  }

  function labelOf(text) {
    const clean = text.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
      .replace(/\s+/g, ' ').trim();
    if (simpleLabel.test(clean)) return { domain: null };
    const match = englishDomain.exec(clean) || turkishDomain.exec(clean);
    const domain = match?.groups.domain;
    return domain && domain.length <= 253 ? { domain: domain.toLowerCase() } : null;
  }

  function metadataPath(node, boundary, allowedLink = null) {
    for (let element = node; element && element !== boundary; element = element.parentElement) {
      if (element.matches(postBoundary)) return false;
      if (element !== allowedLink && element.matches('a, button, [role="button"]')) return false;
      if (element !== node && element.matches(contentBranch)) return false;
    }
    return Boolean(boundary?.contains(node));
  }

  function mediaConversation(article, dialog) {
    const opened = mediaPath.exec(location.pathname);
    if (!opened) return null;
    const postId = opened.groups.id;
    const feed = article.closest(conversation);
    if (!feed) return { feed: null, postId };
    if (!dialog.contains(feed)) return null;
    const conversationId = `urt:conversation:${postId}`;
    if (feed.id !== conversationId && !feed.id.startsWith(`${conversationId}:`)) return null;
    return { feed, postId };
  }

  function postContext(article) {
    const dialog = article.closest(mediaDialog);
    const viewer = dialog ? mediaConversation(article, dialog) : null;
    if (dialog && !viewer) return null;
    const stop = viewer?.feed || dialog;
    for (let node = article.parentElement; node && node !== stop; node = node.parentElement) {
      if (!node.matches(postBoundary)) continue;
      if (dialog && !viewer?.feed && node.matches('aside')) continue;
      return null;
    }
    const parent = article.parentElement;
    const shell = parent?.matches(statusShell) ? parent : null;
    const validRow = row => row && (!dialog || dialog.contains(row)) && (!viewer?.feed || viewer.feed.contains(row));
    const modern = article.closest(modernRow);
    const row = validRow(modern) ? modern : (dialog && validRow(shell) ? shell : null);
    if (row) {
      const status = parseStatus(shell?.getAttribute('data-href')) || articleStatus(article);
      if (status && status.id !== viewer?.postId) {
        return { article, row, shell, status, modern: true, mediaReply: Boolean(viewer) };
      }
    }

    if (viewer) return null;
    const cell = article.closest(legacyCell);
    return article.matches(legacyPost) && cell ? { article, row: cell, shell: null, status: null } : null;
  }

  function hasDisclosure(article) {
    for (const node of article.querySelectorAll(disclosure)) {
      if (!node.matches('div, span, small, a')) continue;
      const link = node.closest('a');
      if (!metadataPath(node, article, link)) continue;
      if (labelOf(node.textContent) || (!node.textContent.trim() && labelOf(node.getAttribute('aria-label') || ''))) {
        return true;
      }
    }
    return false;
  }

  function isAuthorLabelLink(link, article, status) {
    if (!link.matches('a[href]') || !metadataPath(link, article, link)) return false;
    if (link.getAttribute('href').toLowerCase() !== `/${status.handle.toLowerCase()}`) return false;
    const label = labelOf(link.textContent);
    return Boolean(label && !label.domain);
  }

  function hasModernHeader({ article, status }) {
    for (const button of article.querySelectorAll('button[data-slot="xds-menu-trigger"][aria-haspopup="menu"]')) {
      if (!button.querySelector('svg use[href="#icon-more-dots-hor"]')) continue;
      const previous = button.previousElementSibling;
      if (!previous) continue;
      // Current X puts the promoted link directly beside the menu button.
      if (previous.matches('a[href]')) {
        if (isAuthorLabelLink(previous, article, status)) return true;
        continue;
      }
      // Older layouts wrapped the link in a marked single-child container.
      if (!previous.classList.contains(headerMarker) || previous.children.length !== 1) continue;
      const link = previous.firstElementChild;
      if (isAuthorLabelLink(link, article, status)) return true;
    }
    return false;
  }

  function hasTwclidUrl(link) {
    try {
      const url = new URL(link.href);
      return url.protocol === 'https:' && !url.username && !url.password && url.searchParams.has('twclid');
    } catch {
      return false;
    }
  }

  function hasPostTimestamp({ article, status }) {
    // The status ID tells the post's own time apart from a quoted post's, wherever it is rendered.
    return [...article.querySelectorAll('time')].some(time => {
      const link = time.closest('a[href]');
      return link ? parseStatus(link.getAttribute('href'))?.id === status.id : metadataPath(time, article);
    });
  }

  function hasExactDisclosure(article) {
    const excluded = `${postBoundary}, ${contentBranch}`;
    for (const node of article.querySelectorAll('a[href], div, span, small')) {
      if (node.matches(excluded) || node.querySelector(excluded)) continue;
      if (!metadataPath(node, article, node.closest('a'))) continue;
      if (labelOf(node.textContent)) return true;
    }
    return false;
  }

  function hasTwclidAttachment(context) {
    const { article } = context;
    const hasAdLink = [...article.querySelectorAll(adLinks)].some(
      link => metadataPath(link, article, link) && hasTwclidUrl(link)
    );
    if (!hasAdLink) return false;
    return !hasPostTimestamp(context) || hasExactDisclosure(article);
  }

  function hasLegacyLabel({ article, row }) {
    const wrapper = article.parentElement?.closest(placement);
    const scope = wrapper && row.contains(wrapper) && wrapper.querySelectorAll('article').length === 1
      ? wrapper : article;

    // An old disclosure is a dedicated text-and-icon line.
    for (const icon of scope.querySelectorAll(legacyAdIcons)) {
      const svg = icon.closest('svg');
      const line = svg.parentElement;
      const labelNode = svg.nextElementSibling;
      if (!labelNode?.matches('span, div') || labelNode.nextElementSibling) continue;
      const boundary = article.contains(line) ? article : scope;
      if (!metadataPath(line, boundary) || !metadataPath(labelNode, boundary)) continue;
      if (labelOf(labelNode.textContent)) return true;
    }
    return false;
  }

  function articleStatus(article) {
    let status = null;
    for (const time of article.querySelectorAll('a[href] time')) {
      const link = time.closest('a[href]');
      if (!metadataPath(time, article, link)) continue;
      const match = parseStatus(link.getAttribute('href'));
      if (!match) continue;
      if (status && status.id !== match.id) return null;
      status = match;
    }
    if (status) return status;

    for (const link of article.querySelectorAll('[role="group"] a[href$="/analytics"]')) {
      const group = link.closest('[role="group"]');
      if (!metadataPath(group.parentElement, article)) continue;
      const match = parseStatus(link.getAttribute('href').slice(0, -'/analytics'.length));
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

  function inspect(article) {
    const context = postContext(article);
    if (!context) return null;
    const isAd = hasDisclosure(article) || (context.shell && hasModernHeader(context)) ||
      (!context.modern && hasLegacyLabel(context)) || (context.modern && hasTwclidAttachment(context));
    if (!isAd) return null;
    const status = context.status || articleStatus(article);
    const feed = context.modern
      ? context.row.parentElement
      : context.row.closest('section, [role="feed"]') || context.row.parentElement;
    return { target: hideTarget(context), id: status?.id ?? null, feed };
  }

  return {
    inspect,
    mediaReplyRegions: () => document.querySelectorAll(mediaDialog),
    rowSelector: `${legacyCell}, ${modernRow}`,
    headerMarker,
    watchedAttributes: [
      'data-testid', 'data-ad-disclosure', 'data-slot', 'data-href',
      'data-engagement-action', 'data-post-avatar', 'id', 'role', 'href',
      'aria-hidden', 'aria-haspopup', 'aria-label', 'aria-modal', 'hidden', 'class', 'dir', 'lang',
      'contenteditable', 'tabindex', 'd'
    ]
  };
})();
