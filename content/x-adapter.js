'use strict';

// All X-specific selectors, URL patterns and label parsing live here.
// When X changes its markup, update this adapter and add a fixture.
const xAdapter = (() => {
  const mediaDialog = ':is([role="dialog"], [aria-modal="true"])';
  const button = ':is(button, [role="button"])';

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

  const legacyCell = '[data-testid="cellInnerDiv"]';
  const modernRow = `:is(main, [role="main"], ${mediaDialog}) :is(ul, ol, [role="list"]) > :is(li, [role="listitem"])`;

  const selectors = {
    legacyCell,
    legacyPost: 'article[data-testid="tweet"]',
    placement: '[data-testid="placementTracking"]',
    mediaDialog,
    conversation: '[id^="urt:conversation:"]',
    modernRow,
    rowSelector: `${legacyCell}, ${modernRow}`,
    statusShell: 'div:is([role="link"], [role="article"])[data-href]',
    disclosure: '[data-ad-disclosure]',
    headerMarker: 'group-has-[[data-ad-disclosure]]/post:hidden',
    userContent,
    postBoundary: `article, ${userContent}`,
    contentBranch: '[role="link"], [role="article"], [data-href], [dir="auto"], [lang]',
    legacyAdIcons: 'svg path[d^="M20.75 2H3.25A2.25 2.25"], svg path[d^="M21 5.61a10"]',
    adLinks: 'a[href*="twclid"]',
    author: '[data-testid="User-Name"], [data-testid="UserName"], [id$="-author"]',
    text: '[data-testid="tweetText"], [id$="-text"]',
    attachments: '[id$="-attachments"]',
    quote: '[data-testid="quoteTweet"], [data-slot="embedded-tweet-frame"]',
    card: '[data-testid="card.wrapper"]',
    socialContext: '[data-testid="socialContext"]',
    replyMarkers: '[data-testid="replyContext"], [data-testid="replyIndicator"], [data-testid="tweetReplyContext"]'
  };

  const statusPath = /^(?:https:\/\/(?:x\.com|twitter\.com))?\/(?<handle>[a-z0-9_]{1,15})\/status\/(?<id>\d{1,25})\/?$/i;
  const mediaPath = /^\/(?:(?<handle>[a-z0-9_]{1,15})|i\/web)\/status\/(?<id>\d{1,25})\/(?:photo|video)\/[1-9]\d*\/?$/i;
  const profilePath = /^(?:https:\/\/(?:x\.com|twitter\.com))?\/(?<handle>[a-z0-9_]{1,15})\/?$/i;
  const simpleLabel = /^(?:ad|promoted|reklam)$/i;
  const domainPart = '(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])';
  const englishDomain = new RegExp(`^ad from (?<domain>${domainPart})$`, 'i');
  const turkishDomain = new RegExp(`^(?<domain>${domainPart}) adresinden reklam$`, 'i');

  const postActionsClass = '@container/post-actions';
  const interactive = [
    'a[href]', 'button', 'input', 'select', 'textarea', '[contenteditable]', '[role="link"]',
    '[role="button"]', '[role="menuitem"]', '[role="menu"]', '[role="listbox"]', '[tabindex]:not([tabindex="-1"])'
  ].join(', ');

  const ui = {
    button,
    postActionsClass,
    editExclude: '[role="menu"], [role="menuitem"], [contenteditable], [data-testid="tweetText"], [dir="auto"]',
    editButton: '[data-testid="editImageButton"]',
    photoContainer: '[data-testid="tweetPhoto"]',
    videoBoundary: 'article, main, [role="main"], [role="dialog"], body',
    avatar: 'img[alt^="@"]',
    profileMenuExclude: '[role="menu"], [role="listbox"]',
    grok: [
      `article ${button}:is([aria-label="Bu gönderiyi açıkla"], [aria-label="Grok ile bu gönderiyi açıkla"],` +
        '[aria-label="Explain this post" i], [aria-label="Explain this post with Grok" i], [aria-label="Grok actions" i])',
      `article [class~="${postActionsClass}"] ${button}:has(svg :is([data-icon="icon-logo-grok"],` +
        'use[href="#icon-logo-grok"]))'
    ].join(', '),
    photo: '[data-testid="tweetPhoto"], a[href*="/photo/"] img, img[src^="https://pbs.twimg.com/media/"]',
    imageEditHook: [
      '[data-testid="editImageButton"]', '[aria-label="Görseli düzenle" i]', '[aria-label="Görseli Grok ile düzenle" i]',
      '[aria-label="Edit image" i]', '[aria-label="Edit image with Grok" i]',
      'a[href^="/i/grok-redirect"]', 'a[href^="https://x.com/i/grok-redirect"]', 'a[href^="https://twitter.com/i/grok-redirect"]',
      'a[href^="/i/imagine"]', 'a[href^="https://grok.com/imagine"]'
    ].join(', '),
    imageEditTitle: /^(?:görseli (?:grok ile )?düzenle|edit image(?: with grok)?)$/i,
    pip: `${button}:is([aria-label="Resim İçinde Resim" i], [aria-label="Resim içinde resim" i],` +
      '[aria-label="Picture-in-Picture" i], [aria-label="Picture in Picture" i], [data-testid="videoPipButton"])',
    captions: `${button}:is([data-testid="videoCcButton"], [aria-label="Altyazıları göster" i],` +
      '[aria-label="Altyazıları gizle" i], [aria-label="Altyazılar" i], [aria-label="Captions" i], ' +
      '[aria-label="Closed captions" i], ' +
      '[aria-label="Show captions" i], [aria-label="Hide captions" i], [aria-label="Toggle captions" i], ' +
      '[aria-label="Subtitles" i], [aria-label="Show subtitles" i], [aria-label="Hide subtitles" i])',
    videoSettings: `${button}:is([data-testid="videoSettingsButton"], [aria-label="Ayarlar" i],` +
      '[aria-label="Video ayarları"], [aria-label="Settings" i], [aria-label="Video settings" i])',
    player: '[data-testid="videoPlayer"], [data-testid="videoComponent"], [data-slot="xds-video-player"]',
    fullscreen: `${button}:is([aria-label="Tam ekran" i], [aria-label="Tam ekrandan çık"],` +
      '[aria-label="Fullscreen" i], [aria-label="Full screen" i], [aria-label="Exit fullscreen" i], ' +
      '[aria-label="Enter fullscreen" i], [aria-label="Exit full screen" i], [aria-label="Enter full screen" i])',
    profile: '[data-testid="HoverCard"]',
    tooltip: '[role="tooltip"], [data-testid="tooltip"], [data-slot="xds-tooltip-popup"], [data-slot="xds-tooltip-content"]',
    positioner: '[data-base-ui-portal] [data-side]:is([role="presentation"], [data-align])',
    interactive,
    otherPopup: [
      interactive,
      '[role="dialog"]', '[role="alertdialog"]', '[role="alert"]', '[role="status"]',
      '[aria-live]:not([aria-live="off"])',
      '[data-slot^="xds-menu-"]', '[data-slot^="xds-popover-"]', '[data-slot^="xds-toast-"]',
      'img', 'video', 'audio'
    ].join(', '),
    profileActions: /^(?:follow|following|unfollow|profile summary|takip et|takip ediliyor|takibi bırak|profil özeti)$/i,
    sidebarRoot: '[data-rail-overflow]',
    sidebarItem: '[data-rail-overflow] nav a[href], [data-rail-overflow] nav button[data-slot="xds-menu-trigger"], [data-rail-overflow] a[href="/compose/post"]',
    rightSidebar: {
      trends: 'section:has([data-href*="src=trend_click"], a[href*="src=trend_click"], [data-href*="vertical=trends"], a[href*="vertical=trends"])',
      whoToFollow: 'section:has([data-who-to-follow])',
      premium: 'section:has(a[href^="/i/premium_sign_up"])',
      live: 'section:has([data-fleetline-rows], a[href^="/i/spaces/"])',
      footer: 'nav:has(a[href*="x.com/tos"], a[href*="x.com/privacy"])'
    }
  };

  ui.imageEdit = `:is(article, [aria-modal="true"]) :is(${button}, a[href]):is(${ui.imageEditHook}, [title])`;
  ui.rightSidebarSelector = Object.values(ui.rightSidebar).join(', ');

  const repostText = /(?:reposted|reposted by|yeniden paylaştı|yeniden paylaşıldı|yeniden gönderdi|yeniden gönderildi)/i;

  const sidebarRoutes = new Map([
    ['/home', 'home'],
    ['/explore', 'explore'],
    ['/notifications', 'notifications'],
    ['/i/connect_people', 'follow'],
    ['/i/chat', 'chat'],
    ['/i/calls', 'calls'],
    ['/i/grok', 'grok'],
    ['/i/history', 'history'],
    ['/i/jf/creators/studio', 'creatorStudio'],
    ['/compose/articles', 'articles'],
    ['/i/premium_sign_up', 'premium']
  ]);

  function sidebarPath(href) {
    try {
      return new URL(href, 'https://x.com').pathname.replace(/\/+$/, '') || '/';
    } catch {
      return String(href || '').split(/[?#]/)[0].replace(/\/+$/, '') || '/';
    }
  }

  function sidebarItemId(element) {
    if (!element || !element.closest(ui.sidebarRoot)) return null;
    if (element.matches('a[href="/compose/post"]')) return 'compose';
    if (element.matches('button[data-slot="xds-menu-trigger"]') && element.closest('nav')) return 'more';
    if (!element.matches('a[href]')) return null;
    const path = sidebarPath(element.getAttribute('href'));
    const route = sidebarRoutes.get(path.toLowerCase());
    if (route) return route;
    if (element.matches('[data-testid="premium-signup-tab"]')) return 'premium';
    const icon = element.querySelector('svg[data-icon]')?.getAttribute('data-icon') || '';
    if (icon === 'icon-rocket' || icon === 'icon-rocket-fill') return 'creatorStudio';
    if (icon === 'icon-articles' || icon === 'icon-articles-fill') return 'articles';
    if (icon === 'icon-verified-premium' || icon === 'icon-verified-premium-fill') return 'premium';
    if (icon === 'icon-person' || icon === 'icon-person-fill') return 'profile';
    const label = normalizeLabel(element.textContent || '').toLowerCase();
    return label === 'profil' || label === 'profile' ? 'profile' : null;
  }

  function rightSidebarItemId(element) {
    if (!element || element.closest('article')) return null;
    if (element.matches(ui.rightSidebar.footer)) return 'footer';
    if (!element.matches('section')) return null;
    if (element.matches(ui.rightSidebar.whoToFollow)) return 'whoToFollow';
    if (element.matches(ui.rightSidebar.trends)) return 'trends';
    if (element.matches(ui.rightSidebar.live)) return 'live';
    if (element.matches(ui.rightSidebar.premium)) return 'premium';
    return null;
  }

  function isRepost(context) {
    return [...context.article.querySelectorAll(selectors.socialContext)].some(node =>
      repostText.test(normalizeLabel(node.textContent || '')));
  }

  function isReply(context) {
    return Boolean(context.article.querySelector(selectors.replyMarkers));
  }

  function parseStatus(href) {
    const match = statusPath.exec(href || '');
    return match ? { handle: match.groups.handle, id: match.groups.id } : null;
  }

  function parseMediaPostId(pathname) {
    return mediaPath.exec(pathname || '')?.groups.id ?? null;
  }

  function parseProfileHandle(href) {
    return profilePath.exec(href || '')?.groups.handle ?? null;
  }

  function normalizeLabel(text) {
    return text.replace(/\s+/g, ' ').trim();
  }

  function parseAdLabel(text) {
    const clean = text.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '');
    const normalized = normalizeLabel(clean);
    if (simpleLabel.test(normalized)) return { domain: null };
    const match = englishDomain.exec(normalized) || turkishDomain.exec(normalized);
    const domain = match?.groups.domain;
    return domain && domain.length <= 253 ? { domain: domain.toLowerCase() } : null;
  }

  function hasTwclidUrl(link) {
    try {
      const url = new URL(link.href);
      return url.protocol === 'https:' && !url.username && !url.password && url.searchParams.has('twclid');
    } catch {
      return false;
    }
  }

  return {
    selectors,
    ui,
    watchedAttributes: {
      ads: [
        'data-testid', 'data-ad-disclosure', 'data-slot', 'data-href',
        'data-engagement-action', 'data-post-avatar', 'id', 'role', 'href',
        'aria-hidden', 'aria-haspopup', 'aria-label', 'aria-modal', 'hidden', 'class', 'dir', 'lang',
        'contenteditable', 'tabindex', 'd'
      ],
      ui: ['alt', 'aria-live', 'data-icon', 'data-base-ui-portal', 'data-side', 'data-align', 'data-open', 'data-closed']
    },
    parseStatus,
    parseMediaPostId,
    parseProfileHandle,
    normalizeLabel,
    parseAdLabel,
    hasTwclidUrl,
    sidebarItemId,
    rightSidebarItemId,
    isRepost,
    isReply
  };
})();
