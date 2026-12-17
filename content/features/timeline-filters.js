'use strict';

(() => {
  const { hideTarget, articleStatus } = xPostContext;

  function inspectFilter(context, settingKey, predicate) {
    if (!xSettings.isTimelineFilterEnabled(settingKey)) return null;
    if (!predicate(context)) return null;
    const status = context.status || articleStatus(context.article);
    return { target: hideTarget(context), id: status?.id ?? null, feed: context.feed };
  }

  xFeatureRegistry.register({
    id: 'hideReposts',
    kind: 'post',
    counterTypes: ['timelineFilters'],
    inspect(context) {
      return inspectFilter(context, 'hideReposts', xAdapter.isRepost);
    }
  });

  xFeatureRegistry.register({
    id: 'hideReplies',
    kind: 'post',
    counterTypes: ['timelineFilters'],
    inspect(context) {
      return inspectFilter(context, 'hideReplies', xAdapter.isReply);
    }
  });
})();
