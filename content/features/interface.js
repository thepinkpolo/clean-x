'use strict';

(() => {
  const ui = xAdapter.ui;
  const label = xAdapter.normalizeLabel;

  function isPhotoEdit(element) {
    if (element.closest(ui.editExclude)) return false;
    const post = element.closest('article');
    const boundary = post || element.closest('[aria-modal="true"]');
    if (!boundary || (!post && boundary.querySelector('[contenteditable]'))) return false;
    if (element.closest(ui.photoContainer) || (post && element.matches(ui.editButton))) return true;

    // Keep the containing image and its own link visible.
    for (let node = element.parentElement; node && node !== boundary; node = node.parentElement) {
      if (node.querySelector(ui.photo)) return true;
    }
    return false;
  }

  function isVideoControl(element) {
    if (element.closest('[role="menu"], nav')) return false;
    if (element.closest(ui.player)) return true;
    // The modern player can omit test IDs. Its media and other controls share a local wrapper.
    for (let node = element.parentElement; node; node = node.parentElement) {
      if (node.matches(ui.videoBoundary)) return false;
      if (node.querySelector('video') && node.querySelector(`${ui.fullscreen}, ${ui.pip}`)) return true;
    }
    return false;
  }

  function isProfileCard(element) {
    if (element.querySelector(ui.profileMenuExclude)) return false;
    const links = [...element.querySelectorAll('a[href]')];
    for (const avatar of element.querySelectorAll(ui.avatar)) {
      const handle = avatar.alt.slice(1).toLowerCase();
      const profileLinks = links.filter(link =>
        xAdapter.parseProfileHandle(link.getAttribute('href'))?.toLowerCase() === handle);
      if (profileLinks.length >= 2) return true;
      if (profileLinks.length === 1 && [...element.querySelectorAll('button')].some(action =>
        ui.profileActions.test(label(action.textContent)) ||
        ui.profileActions.test(label(action.getAttribute('aria-label') || '')))) {
        return true;
      }
    }
    return false;
  }

  xFeatureRegistry.register({
    id: 'imageEdit',
    kind: 'ui',
    settingKey: 'mediaControls',
    counterTypes: ['imageEditButtons'],
    selector: ui.imageEdit,
    match(element, getTitle) {
      if (!element.matches(ui.imageEdit)) return null;
      if (!element.matches(ui.imageEditHook) && !ui.imageEditTitle.test(getTitle(element) || '')) return null;
      return isPhotoEdit(element) ? 'imageEditButtons' : null;
    }
  });

  xFeatureRegistry.register({
    id: 'grok',
    kind: 'ui',
    settingKey: 'grok',
    counterTypes: ['grokButtons'],
    selector: ui.grok,
    match(element) {
      return element.matches(ui.grok) ? 'grokButtons' : null;
    }
  });

  xFeatureRegistry.register({
    id: 'pip',
    kind: 'ui',
    settingKey: 'mediaControls',
    counterTypes: ['pipButtons'],
    selector: ui.pip,
    match(element) {
      return element.matches(ui.pip) ? 'pipButtons' : null;
    }
  });

  xFeatureRegistry.register({
    id: 'captions',
    kind: 'ui',
    settingKey: 'mediaControls',
    counterTypes: ['captionButtons'],
    selector: ui.captions,
    match(element) {
      return element.matches(ui.captions) && isVideoControl(element) ? 'captionButtons' : null;
    }
  });

  xFeatureRegistry.register({
    id: 'videoSettings',
    kind: 'ui',
    settingKey: 'mediaControls',
    counterTypes: ['videoSettingsButtons'],
    selector: ui.videoSettings,
    match(element) {
      return element.matches(ui.videoSettings) && isVideoControl(element) ? 'videoSettingsButtons' : null;
    }
  });

  xFeatureRegistry.register({
    id: 'profileCards',
    kind: 'ui',
    settingKey: 'profileCards',
    counterTypes: ['profileCards'],
    selector: `${ui.profile}, ${ui.positioner}`,
    match(element) {
      if (element.matches(ui.profile)) return 'profileCards';
      if (!element.matches(ui.positioner) ||
          element.querySelector(`${ui.profile}, ${ui.tooltip}, ${ui.positioner}`)) return null;
      return isProfileCard(element) ? 'profileCards' : null;
    }
  });

  xFeatureRegistry.register({
    id: 'tooltips',
    kind: 'ui',
    settingKey: 'tooltips',
    counterTypes: ['tooltips'],
    selector: `${ui.tooltip}, ${ui.positioner}`,
    match(element) {
      if (!element.matches(ui.profile) && element.matches(ui.tooltip) &&
          !element.matches(ui.interactive) && !element.querySelector(ui.interactive)) {
        return 'tooltips';
      }
      if (!element.matches(ui.positioner) ||
          element.querySelector(`${ui.profile}, ${ui.tooltip}, ${ui.positioner}`)) return null;
      if (isProfileCard(element)) return null;

      // For plain Base UI tooltips, the portal and passive content identify the
      // overlay. Its text may be localized or generated, such as a timestamp.
      if (element.matches(ui.otherPopup) || element.querySelector(ui.otherPopup)) return null;
      return element.textContent.trim() ? 'tooltips' : null;
    }
  });
})();
