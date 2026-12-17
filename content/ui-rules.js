'use strict';

const xAdblockUiRules = (() => {
  const button = ':is(button, [role="button"])';
  const postActionsClass = '@container/post-actions';
  const grok = [
    `article ${button}:is([aria-label="Bu gönderiyi açıkla"], [aria-label="Grok ile bu gönderiyi açıkla"],` +
      '[aria-label="Explain this post" i], [aria-label="Explain this post with Grok" i], [aria-label="Grok actions" i])',
    `article [class~="${postActionsClass}"] ${button}:has(svg :is([data-icon="icon-logo-grok"],` +
      'use[href="#icon-logo-grok"]))'
  ].join(', ');
  const photo = '[data-testid="tweetPhoto"], a[href*="/photo/"] img, img[src^="https://pbs.twimg.com/media/"]';
  const imageEditHook = [
    '[data-testid="editImageButton"]', '[aria-label="Görseli düzenle" i]', '[aria-label="Görseli Grok ile düzenle" i]',
    '[aria-label="Edit image" i]', '[aria-label="Edit image with Grok" i]',
    'a[href^="/i/grok-redirect"]', 'a[href^="https://x.com/i/grok-redirect"]', 'a[href^="https://twitter.com/i/grok-redirect"]',
    'a[href^="/i/imagine"]', 'a[href^="https://grok.com/imagine"]'
  ].join(', ');
  const imageEdit = `:is(article, [aria-modal="true"]) :is(${button}, a[href]):is(${imageEditHook}, [title])`;
  const imageEditTitle = /^(?:görseli (?:grok ile )?düzenle|edit image(?: with grok)?)$/i;
  const pip = `${button}:is([aria-label="Resim İçinde Resim" i], [aria-label="Resim içinde resim" i],` +
    '[aria-label="Picture-in-Picture" i], [aria-label="Picture in Picture" i], [data-testid="videoPipButton"])';
  const captions = `${button}:is([data-testid="videoCcButton"], [aria-label="Altyazıları göster" i],` +
    '[aria-label="Altyazıları gizle" i], [aria-label="Altyazılar" i], [aria-label="Captions" i], ' +
    '[aria-label="Closed captions" i], ' +
    '[aria-label="Show captions" i], [aria-label="Hide captions" i], [aria-label="Toggle captions" i], ' +
    '[aria-label="Subtitles" i], [aria-label="Show subtitles" i], [aria-label="Hide subtitles" i])';
  const videoSettings = `${button}:is([data-testid="videoSettingsButton"], [aria-label="Ayarlar" i],` +
    '[aria-label="Video ayarları"], [aria-label="Settings" i], [aria-label="Video settings" i])';
  const player = '[data-testid="videoPlayer"], [data-testid="videoComponent"], [data-slot="xds-video-player"]';
  const fullscreen = `${button}:is([aria-label="Tam ekran" i], [aria-label="Tam ekrandan çık"],` +
    '[aria-label="Fullscreen" i], [aria-label="Full screen" i], [aria-label="Exit fullscreen" i], ' +
    '[aria-label="Enter fullscreen" i], [aria-label="Exit full screen" i], [aria-label="Enter full screen" i])';
  const profile = '[data-testid="HoverCard"]';
  const tooltip = '[role="tooltip"], [data-testid="tooltip"], [data-slot="xds-tooltip-popup"], [data-slot="xds-tooltip-content"]';
  const positioner = '[data-base-ui-portal] [data-side]:is([role="presentation"], [data-align])';
  const interactive = [
    'a[href]', 'button', 'input', 'select', 'textarea', '[contenteditable]', '[role="link"]',
    '[role="button"]', '[role="menuitem"]', '[role="menu"]', '[role="listbox"]', '[tabindex]:not([tabindex="-1"])'
  ].join(', ');
  const otherPopup = [
    interactive, '[role="dialog"]',
    '[role="alertdialog"]', '[role="alert"]', '[role="status"]', '[aria-live]:not([aria-live="off"])',
    '[data-slot^="xds-menu-"]', '[data-slot^="xds-popover-"]', '[data-slot^="xds-toast-"]',
    'img', 'video', 'audio'
  ].join(', ');
  const profileActions = /^(?:follow|following|unfollow|profile summary|takip et|takip ediliyor|takibi bırak|profil özeti)$/i;
  const profilePath = /^(?:https:\/\/(?:x\.com|twitter\.com))?\/(?<handle>[a-z0-9_]{1,15})\/?$/i;

  const label = text => text.replace(/\s+/g, ' ').trim();

  function isPhotoEdit(element) {
    if (element.closest('[role="menu"], [role="menuitem"], [contenteditable], [data-testid="tweetText"], [dir="auto"]')) {
      return false;
    }
    const post = element.closest('article');
    const boundary = post || element.closest('[aria-modal="true"]');
    if (!boundary || (!post && boundary.querySelector('[contenteditable]'))) return false;
    if (element.closest('[data-testid="tweetPhoto"]') ||
        (post && element.matches('[data-testid="editImageButton"]'))) return true;

    // Keep the containing image and its own link visible.
    for (let node = element.parentElement; node && node !== boundary; node = node.parentElement) {
      if (node.querySelector(photo)) return true;
    }
    return false;
  }

  function isVideoControl(element) {
    if (element.closest('[role="menu"], nav')) return false;
    if (element.closest(player)) return true;
    // The modern player can omit test IDs. Its media and other controls share a local wrapper.
    for (let node = element.parentElement; node; node = node.parentElement) {
      if (node.matches('article, main, [role="main"], [role="dialog"], body')) return false;
      if (node.querySelector('video') && node.querySelector(`${fullscreen}, ${pip}`)) return true;
    }
    return false;
  }

  function isProfileCard(element) {
    if (element.querySelector('[role="menu"], [role="listbox"]')) return false;
    const links = [...element.querySelectorAll('a[href]')];
    for (const avatar of element.querySelectorAll('img[alt^="@"]')) {
      const handle = avatar.alt.slice(1).toLowerCase();
      const profileLinks = links.filter(link =>
        profilePath.exec(link.getAttribute('href'))?.groups.handle.toLowerCase() === handle);
      if (profileLinks.length >= 2) return true;
      if (profileLinks.length === 1 && [...element.querySelectorAll(button)].some(action =>
        profileActions.test(label(action.textContent)) || profileActions.test(label(action.getAttribute('aria-label') || '')))) {
        return true;
      }
    }
    return false;
  }

  function kind(element, getTitle) {
    if (element.matches(imageEdit) &&
        (element.matches(imageEditHook) || imageEditTitle.test(getTitle(element) || '')) &&
        isPhotoEdit(element)) return 'imageEditButtons';
    if (element.matches(grok)) return 'grokButtons';
    if (element.matches(pip)) return 'pipButtons';
    if (element.matches(captions) && isVideoControl(element)) return 'captionButtons';
    if (element.matches(videoSettings) && isVideoControl(element)) return 'videoSettingsButtons';
    if (element.matches(profile)) return 'profileCards';
    if (element.matches(tooltip) && !element.matches(interactive) && !element.querySelector(interactive)) return 'tooltips';
    if (!element.matches(positioner) || element.querySelector(`${profile}, ${tooltip}, ${positioner}`)) return null;
    if (isProfileCard(element)) return 'profileCards';

    // For plain Base UI tooltips, the portal and passive content identify the
    // overlay. Its text may be localized or generated, such as a timestamp.
    if (element.matches(otherPopup) || element.querySelector(otherPopup)) return null;
    return element.textContent.trim() ? 'tooltips' : null;
  }

  return {
    kind,
    photo,
    player,
    postActionsClass,
    selector: [grok, imageEdit, pip, captions, videoSettings, profile, tooltip, positioner].join(', '),
    watchedAttributes: ['alt', 'aria-live', 'data-icon', 'data-base-ui-portal', 'data-side', 'data-align', 'data-open', 'data-closed']
  };
})();
