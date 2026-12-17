'use strict';

(() => {
  xFeatureRegistry.register({
    id: 'sidebar',
    kind: 'ui',
    counterTypes: ['sidebarItems'],
    selector: xAdapter.ui.sidebarItem,
    match(element) {
      const item = xAdapter.sidebarItemId(element);
      if (!item) return null;
      return xSettings.isSidebarVisible(item) ? null : 'sidebarItems';
    }
  });
})();
