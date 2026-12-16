import i18n from './index';

type AnyRecord = Record<string, unknown>;

const buildKey = (prefix: string, key: string): string => {
  return prefix.length > 0 ? `${prefix}.${key}` : key;
};

const translateValue = (
  namespace: string,
  keyPath: string,
  fallbackValue: unknown
): unknown => {
  if (typeof fallbackValue === 'string') {
    return i18n.t(keyPath, {
      ns: namespace,
      defaultValue: fallbackValue,
    });
  }

  if (Array.isArray(fallbackValue)) {
    return fallbackValue.map((item, index) => {
      const itemPath = buildKey(keyPath, String(index));
      return translateValue(namespace, itemPath, item);
    });
  }

  if (fallbackValue !== null && typeof fallbackValue === 'object') {
    return createI18nTextProxy(namespace, keyPath, fallbackValue as AnyRecord);
  }

  return fallbackValue;
};

export const translateI18nText = (
  namespace: string,
  keyPath: string,
  fallbackValue: string,
  options: Record<string, unknown> = {}
): string =>
  i18n.t(keyPath, {
    ...options,
    ns: namespace,
    defaultValue: fallbackValue,
  });

export const createI18nTextProxy = <T extends object>(
  namespace: string,
  prefix: string,
  fallbackObject: T
): T => {
  return new Proxy(fallbackObject, {
    get(target, property) {
      if (typeof property !== 'string') {
        return Reflect.get(target, property);
      }

      const fallbackValue = (target as AnyRecord)[property];
      const keyPath = buildKey(prefix, property);
      return translateValue(namespace, keyPath, fallbackValue);
    },
  }) as T;
};
