export const DEFAULT_QUOTE_TIMES = Object.freeze(['08:00','13:00','21:00']);

export function validQuoteSettings(value) {
  const enabled = value?.enabled;
  const validEnabled = typeof enabled === 'boolean' ||
    (Array.isArray(enabled) && enabled.length === DEFAULT_QUOTE_TIMES.length &&
      [...enabled].every(slot => typeof slot === 'boolean'));
  const times = value?.times;
  return validEnabled && Array.isArray(times) && times.length === DEFAULT_QUOTE_TIMES.length &&
    new Set(times).size === times.length && times.every(time => typeof time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(time));
}

export function quoteSettings(value) {
  if (!validQuoteSettings(value)) {
    return {enabled: DEFAULT_QUOTE_TIMES.map(() => false), times: [...DEFAULT_QUOTE_TIMES]};
  }
  const {enabled, times} = value;
  return {
    enabled: Array.isArray(enabled) ? [...enabled] : times.map(() => enabled),
    times: [...times]
  };
}
