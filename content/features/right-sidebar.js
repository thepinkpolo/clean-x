'use strict';

(() => {
  xFeatureRegistry.register({
    id: 'rightSidebar',
    kind: 'ui',
    counterTypes: ['rightSidebarItems'],
    selector: xAdapter.ui.rightSidebarSelector,
    match(element) {
      const item = xAdapter.rightSidebarItemId(element);
      if (!item) return null;
      return xSettings.isRightSidebarVisible(item) ? null : 'rightSidebarItems';
    }
  });
})();
