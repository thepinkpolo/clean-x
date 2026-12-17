export const hideTypes = [
  'ads', 'grokButtons', 'profileCards', 'tooltips', 'pipButtons', 'captionButtons', 'videoSettingsButtons',
  'imageEditButtons', 'sidebarItems', 'rightSidebarItems', 'timelineFilters', 'filters'
];

const validCount = value => Number.isSafeInteger(value) && value >= 0 ? value : 0;
const add = (left, right) => Math.min(left + right, Number.MAX_SAFE_INTEGER);
const counterFormat = 1;

export function createCounters({ storage }) {
  let queue = Promise.resolve();

  const emptyTotals = () => Object.fromEntries(hideTypes.map(key => [key, 0]));

  async function apply(counts) {
    const { stats: previous } = await storage.local.get('stats');
    // The format change resets the old counters once. The format marker and
    // the first batch commit together so later starts keep the new counts.
    const current = previous?.format === counterFormat;
    const previousTypes = current ? previous.totalsByType : undefined;
    const totalsByType = Object.fromEntries(hideTypes.map(key => [
      key, add(validCount(previousTypes?.[key]), counts[key] || 0)
    ]));
    if (!current || hideTypes.some(key => previousTypes?.[key] !== totalsByType[key])) {
      await storage.local.set({ stats: { format: counterFormat, totalsByType } });
    }
    const total = Object.values(totalsByType).reduce(add, 0);
    return { total, totalsByType };
  }

  async function reset() {
    const totalsByType = emptyTotals();
    await storage.local.set({ stats: { format: counterFormat, totalsByType } });
    return { total: 0, totalsByType };
  }

  const update = (counts = {}) => {
    const result = queue.then(() => apply(counts));
    queue = result.catch(() => {});
    return result;
  };
  update.reset = () => {
    const result = queue.then(() => reset());
    queue = result.catch(() => {});
    return result;
  };
  return update;
}
