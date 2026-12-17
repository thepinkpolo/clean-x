'use strict';

(() => {
  const { selectors } = xAdapter;
  const { metadataPath, articleStatus, hideTarget } = xPostContext;

  function hasDisclosure(article) {
    for (const node of article.querySelectorAll(selectors.disclosure)) {
      if (!node.matches('div, span, small, a')) continue;
      const link = node.closest('a');
      if (!metadataPath(node, article, link)) continue;
      if (xAdapter.parseAdLabel(node.textContent) ||
          (!node.textContent.trim() && xAdapter.parseAdLabel(node.getAttribute('aria-label') || ''))) {
        return true;
      }
    }
    return false;
  }

  function isAuthorLabelLink(link, article, status) {
    if (!link.matches('a[href]') || !metadataPath(link, article, link)) return false;
    if (link.getAttribute('href').toLowerCase() !== `/${status.handle.toLowerCase()}`) return false;
    const label = xAdapter.parseAdLabel(link.textContent);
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
      if (!previous.classList.contains(selectors.headerMarker) || previous.children.length !== 1) continue;
      if (isAuthorLabelLink(previous.firstElementChild, article, status)) return true;
    }
    return false;
  }

  function hasPostTimestamp({ article, status }) {
    // The status ID tells the post's own time apart from a quoted post's, wherever it is rendered.
    return [...article.querySelectorAll('time')].some(time => {
      const link = time.closest('a[href]');
      return link
        ? xAdapter.parseStatus(link.getAttribute('href'))?.id === status.id
        : metadataPath(time, article);
    });
  }

  function hasExactDisclosure(article) {
    const excluded = `${selectors.postBoundary}, ${selectors.contentBranch}`;
    for (const node of article.querySelectorAll('a[href], div, span, small')) {
      if (node.matches(excluded) || node.querySelector(excluded)) continue;
      if (!metadataPath(node, article, node.closest('a'))) continue;
      if (xAdapter.parseAdLabel(node.textContent)) return true;
    }
    return false;
  }

  function hasTwclidAttachment(context) {
    const { article } = context;
    const hasAdLink = [...article.querySelectorAll(selectors.adLinks)].some(
      link => metadataPath(link, article, link) && xAdapter.hasTwclidUrl(link)
    );
    if (!hasAdLink) return false;
    return !hasPostTimestamp(context) || hasExactDisclosure(article);
  }

  function hasLegacyLabel({ article, row }) {
    const wrapper = article.parentElement?.closest(selectors.placement);
    const scope = wrapper && row.contains(wrapper) && wrapper.querySelectorAll('article').length === 1
      ? wrapper : article;

    // An old disclosure is a dedicated text-and-icon line.
    for (const icon of scope.querySelectorAll(selectors.legacyAdIcons)) {
      const svg = icon.closest('svg');
      const line = svg.parentElement;
      const labelNode = svg.nextElementSibling;
      if (!labelNode?.matches('span, div') || labelNode.nextElementSibling) continue;
      const boundary = article.contains(line) ? article : scope;
      if (!metadataPath(line, boundary) || !metadataPath(labelNode, boundary)) continue;
      if (xAdapter.parseAdLabel(labelNode.textContent)) return true;
    }
    return false;
  }

  function inspect(context) {
    const { article, shell, modern } = context;
    const isAd = hasDisclosure(article) ||
      (shell && hasModernHeader(context)) ||
      (!modern && hasLegacyLabel(context)) ||
      (modern && hasTwclidAttachment(context));
    if (!isAd) return null;
    const status = context.status || articleStatus(article);
    return {
      target: hideTarget(context),
      id: status?.id ?? null,
      feed: context.feed
    };
  }

  xFeatureRegistry.register({
    id: 'ads',
    kind: 'post',
    settingKey: 'ads',
    counterTypes: ['ads'],
    inspect
  });
})();
