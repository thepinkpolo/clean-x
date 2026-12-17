'use strict';

// Feature modules register here. The timeline engine only talks to this registry.
const xFeatureRegistry = (() => {
  const features = [];

  function register(feature) {
    if (!feature?.id || !feature?.kind) {
      throw new Error('Invalid feature definition');
    }
    features.push(feature);
  }

  function enabled(feature) {
    return feature.settingKey ? xSettings.isEnabled(feature.settingKey) : true;
  }

  function inspectPost(article) {
    const context = xPostContext.postContext(article);
    if (!context) return null;
    for (const feature of features) {
      if (feature.kind !== 'post' || !enabled(feature)) continue;
      const match = feature.inspect(context);
      if (match) return { ...match, kind: feature.counterTypes?.[0] || 'ads' };
    }
    return null;
  }

  function uiKind(element, getTitle) {
    for (const feature of features) {
      if (feature.kind !== 'ui' || !enabled(feature)) continue;
      const kind = feature.match(element, getTitle);
      if (kind) return kind;
    }
    return null;
  }

  function uiSelector() {
    return features
      .filter(feature => feature.kind === 'ui')
      .map(feature => feature.selector)
      .join(', ');
  }

  function summarize(context) {
    return {
      status: context.status,
      modern: context.modern,
      mediaReply: context.mediaReply,
      hasAuthor: Boolean(context.author),
      hasText: Boolean(context.text),
      hasAttachments: Boolean(context.attachments),
      hasQuote: Boolean(context.quote),
      hasCard: Boolean(context.card)
    };
  }

  function diagnose(article) {
    const context = xPostContext.postContext(article);
    if (!context) return { context: null, features: [] };
    return {
      context: summarize(context),
      features: features
        .filter(feature => feature.kind === 'post')
        .map(feature => {
          const isEnabled = enabled(feature);
          const match = feature.inspect(context);
          return { id: feature.id, enabled: isEnabled, matched: Boolean(match) };
        })
    };
  }

  return {
    register,
    inspectPost,
    uiKind,
    uiSelector,
    diagnose,
    features
  };
})();
