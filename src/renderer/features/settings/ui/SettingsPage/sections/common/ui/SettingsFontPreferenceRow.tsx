// 中文：正式通用外观设置中的系统字体选择行；只保存家族名，不处理字体文件。
import {
  Check,
  ChevronDown,
  LoaderCircle,
  RefreshCw,
  Search,
} from 'lucide-react';
import {
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import {
  listInstalledSystemFonts,
  normalizeInterfaceFontFamily,
  toInterfaceFontStack,
} from 'renderer/shared/ui/theme/interfaceTypography';
import { ThemePortalHostContext } from 'renderer/shared/ui/theme/themePortalHost';

type FontCatalogState = 'idle' | 'ready' | 'loading' | 'error';

/** 中文：字体弹层脱离滚动区后，按触发按钮和窗口可用空间固定定位。 */
type FontPickerViewportPosition = {
  /** 中文：弹层左边缘相对视口的位置。 */
  left: number;
  /** 中文：向下展开时弹层顶部相对视口的位置。 */
  top: number | null;
  /** 中文：向上展开时弹层底部相对视口的位置。 */
  bottom: number | null;
  /** 中文：弹层在当前方向可使用的最大高度。 */
  maxHeight: number;
};

/** 中文：避免浏览器权限或系统字体 API 未返回时让设置面板永久转圈。 */
const FONT_CATALOG_TIMEOUT_MS = 10_000;

/** 中文：字体偏好行的受控参数，正式值由设置 Store 提供。 */
export interface SettingsFontPreferenceRowProps {
  /** 中文：当前选中的系统字体家族；空值表示系统默认字体。 */
  value: string | null;
  /** 中文：用户选中字体后提交给设置 Store 的唯一回调。 */
  onChange: (value: string | null) => void;
  /** 中文：可替换字体目录读取器，仅供测试和 Storybook 注入。 */
  loadSystemFonts?: () => Promise<readonly string[]>;
}

/** 中文：正式设置组件默认读取本机已安装的系统字体家族名。 */
const loadInstalledFonts = listInstalledSystemFonts;

export function SettingsFontPreferenceRow({
  value,
  onChange,
  loadSystemFonts = loadInstalledFonts,
}: SettingsFontPreferenceRowProps) {
  const { t } = useTranslation('settings');
  const themePortalHost = useContext(ThemePortalHostContext);
  const pickerId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDialogElement>(null);
  const requestIdRef = useRef(0);
  const [isOpen, setIsOpen] = useState(false);
  const [pickerPosition, setPickerPosition] =
    useState<FontPickerViewportPosition | null>(null);
  const [query, setQuery] = useState('');
  const [fonts, setFonts] = useState<string[]>([]);
  const [catalogState, setCatalogState] = useState<FontCatalogState>('idle');

  const normalizedValue = normalizeInterfaceFontFamily(value);
  const pickerPortalTarget =
    themePortalHost === undefined
      ? typeof document === 'undefined'
        ? null
        : document.body
      : themePortalHost;
  const currentLabel = normalizedValue ?? t('typography.systemDefault');
  const visibleFonts = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    return fonts.filter(font =>
      font.toLocaleLowerCase().includes(normalizedQuery)
    );
  }, [fonts, query]);

  const refreshFontCatalog = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    let timeoutId: number | undefined;
    setCatalogState('loading');
    try {
      const timeout = new Promise<never>((_, reject) => {
        timeoutId = window.setTimeout(
          () => reject(new Error('local-font-access-timeout')),
          FONT_CATALOG_TIMEOUT_MS
        );
      });
      const nextFonts = await Promise.race([loadSystemFonts(), timeout]);
      if (requestId !== requestIdRef.current) return;
      setFonts(
        [
          ...new Set(
            nextFonts
              .map(normalizeInterfaceFontFamily)
              .filter((family): family is string => family !== null)
          ),
        ].sort((left, right) =>
          left.localeCompare(right, undefined, { sensitivity: 'base' })
        )
      );
      setCatalogState('ready');
    } catch {
      if (requestId === requestIdRef.current) setCatalogState('error');
    } finally {
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
    }
  }, [loadSystemFonts]);

  useEffect(
    () => () => {
      requestIdRef.current += 1;
    },
    []
  );

  useLayoutEffect(() => {
    if (!isOpen) return;

    const updatePickerPosition = () => {
      const trigger = triggerRef.current;
      if (!trigger) return;

      const bounds = trigger.getBoundingClientRect();
      const viewportPadding = 16;
      const pickerGap = 8;
      const pickerWidth = Math.min(
        352,
        window.innerWidth - viewportPadding * 2
      );
      const spaceBelow = Math.max(
        0,
        window.innerHeight - bounds.bottom - pickerGap - viewportPadding
      );
      const spaceAbove = Math.max(0, bounds.top - pickerGap - viewportPadding);
      const opensAbove = spaceBelow < 360 && spaceAbove > spaceBelow;
      const availableHeight = opensAbove ? spaceAbove : spaceBelow;
      const left = Math.max(
        viewportPadding,
        Math.min(
          bounds.right - pickerWidth,
          window.innerWidth - pickerWidth - viewportPadding
        )
      );

      setPickerPosition({
        left,
        top: opensAbove ? null : bounds.bottom + pickerGap,
        bottom: opensAbove ? window.innerHeight - bounds.top + pickerGap : null,
        maxHeight: Math.min(512, availableHeight),
      });
    };

    updatePickerPosition();
    window.addEventListener('resize', updatePickerPosition);
    document.addEventListener('scroll', updatePickerPosition, true);
    return () => {
      window.removeEventListener('resize', updatePickerPosition);
      document.removeEventListener('scroll', updatePickerPosition, true);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const closeOnOutsidePointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        !containerRef.current?.contains(target) &&
        !popoverRef.current?.contains(target)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener('pointerdown', closeOnOutsidePointer);
    return () =>
      document.removeEventListener('pointerdown', closeOnOutsidePointer);
  }, [isOpen]);

  function togglePicker() {
    if (isOpen) {
      setIsOpen(false);
      setPickerPosition(null);
      return;
    }
    setIsOpen(true);
    if (catalogState === 'idle' || catalogState === 'error') {
      void refreshFontCatalog();
    }
  }

  function selectFont(family: string | null) {
    onChange(family);
    setIsOpen(false);
    setPickerPosition(null);
    setQuery('');
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div className="min-w-48 flex-1">
        <p className="text-sm font-medium text-foreground">
          {t('typography.title')}
        </p>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">
          {t('typography.description')}
        </p>
      </div>

      <div ref={containerRef} className="relative flex items-center gap-3">
        <span
          data-testid="font-sample"
          className="hidden text-xs text-muted-foreground sm:inline"
          style={{
            fontFamily: toInterfaceFontStack(normalizedValue) ?? undefined,
          }}
        >
          {t('typography.sample')}
        </span>
        <button
          ref={triggerRef}
          type="button"
          aria-expanded={isOpen}
          aria-controls={pickerId}
          aria-label={t('typography.changeFont', { font: currentLabel })}
          onClick={togglePicker}
          className="inline-flex min-w-36 items-center justify-between gap-3 rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground transition-colors hover:bg-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-ui-action"
        >
          <span className="truncate">{currentLabel}</span>
          <ChevronDown
            aria-hidden="true"
            size={15}
            className={`shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`}
          />
        </button>

        {isOpen && pickerPosition && pickerPortalTarget
          ? createPortal(
              <dialog
                ref={popoverRef}
                id={pickerId}
                open
                aria-label={t('typography.installedFonts')}
                onKeyDown={event => {
                  if (event.key === 'Escape') {
                    setIsOpen(false);
                    setPickerPosition(null);
                  }
                }}
                data-settings-font-picker="true"
                className="settings-font-picker-popover"
                style={{
                  position: 'fixed',
                  left: `${pickerPosition.left}px`,
                  top:
                    pickerPosition.top === null
                      ? 'auto'
                      : `${pickerPosition.top}px`,
                  bottom:
                    pickerPosition.bottom === null
                      ? 'auto'
                      : `${pickerPosition.bottom}px`,
                  maxHeight: `${pickerPosition.maxHeight}px`,
                }}
              >
                <div className="flex items-center justify-between gap-3 px-1 pb-2">
                  <p className="text-sm font-medium">
                    {t('typography.installedFonts')}
                  </p>
                  <span className="text-xs text-muted-foreground">
                    {catalogState === 'ready'
                      ? t('typography.fontCount', {
                          count: visibleFonts.length,
                        })
                      : ''}
                  </span>
                </div>

                <div data-font-search-wrapper className="relative block">
                  <Search
                    aria-hidden="true"
                    size={14}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                  />
                  <input
                    type="search"
                    aria-label={t('typography.searchLabel')}
                    placeholder={t('typography.searchPlaceholder')}
                    value={query}
                    onChange={event => setQuery(event.currentTarget.value)}
                    className="ui-field w-full rounded-lg bg-background py-2 pl-9 pr-3 text-sm placeholder:text-muted-foreground"
                  />
                </div>

                {catalogState === 'loading' ? (
                  <output className="flex min-h-28 items-center justify-center gap-2 text-sm text-muted-foreground">
                    <LoaderCircle
                      aria-hidden="true"
                      size={15}
                      className="animate-spin motion-reduce:animate-none"
                    />
                    {t('typography.loading')}
                  </output>
                ) : catalogState === 'error' ? (
                  <div className="space-y-2 px-2 py-4">
                    <p className="text-sm font-medium">
                      {t('typography.readErrorTitle')}
                    </p>
                    <p className="text-xs leading-5 text-muted-foreground">
                      {t('typography.readErrorDescription')}
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => selectFont(null)}
                        className="rounded-md px-2 py-1 text-sm text-ui-action transition-colors hover:bg-accent"
                      >
                        {t('typography.useSystemDefault')}
                      </button>
                      <button
                        type="button"
                        onClick={() => void refreshFontCatalog()}
                        className="rounded-md px-2 py-1 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                      >
                        {t('typography.retry')}
                      </button>
                    </div>
                  </div>
                ) : catalogState === 'ready' ? (
                  <>
                    <div
                      role="radiogroup"
                      aria-label={t('typography.installedFonts')}
                      data-font-option-list="true"
                      className="[scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                    >
                      <FontOption
                        family={null}
                        label={t('typography.systemDefault')}
                        selected={normalizedValue === null}
                        pickerId={pickerId}
                        sample={t('typography.systemSample')}
                        onSelect={selectFont}
                      />
                      {visibleFonts.map(family => (
                        <FontOption
                          key={family}
                          family={family}
                          label={family}
                          selected={normalizedValue === family}
                          pickerId={pickerId}
                          sample={t('typography.sample')}
                          onSelect={selectFont}
                        />
                      ))}
                    </div>
                    {visibleFonts.length === 0 ? (
                      <p className="px-2 py-3 text-center text-sm text-muted-foreground">
                        {fonts.length === 0
                          ? t('typography.noInstalledFonts')
                          : t('typography.noSearchResults')}
                      </p>
                    ) : null}
                  </>
                ) : null}

                <div className="mt-2 flex items-center justify-between gap-3 border-t border-border pt-2">
                  <p className="text-xs leading-5 text-muted-foreground">
                    {t('typography.installHint')}
                  </p>
                  <button
                    type="button"
                    aria-label={t('typography.refresh')}
                    title={t('typography.refresh')}
                    onClick={() => void refreshFontCatalog()}
                    disabled={catalogState === 'loading'}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-50"
                  >
                    {catalogState === 'loading' ? (
                      <LoaderCircle
                        aria-hidden="true"
                        size={14}
                        className="animate-spin motion-reduce:animate-none"
                      />
                    ) : (
                      <RefreshCw aria-hidden="true" size={14} />
                    )}
                  </button>
                </div>
              </dialog>,
              pickerPortalTarget
            )
          : null}
      </div>
    </div>
  );
}

/** 中文：单项字体选择器只暴露字体名称，绝不载入本机字体文件。 */
function FontOption({
  family,
  label,
  selected,
  pickerId,
  sample,
  onSelect,
}: {
  /** 中文：字体家族名称；空值代表系统默认。 */
  family: string | null;
  /** 中文：当前界面语言下显示的字体标签。 */
  label: string;
  /** 中文：是否与正式设置中的当前选择一致。 */
  selected: boolean;
  /** 中文：用于隔离多个设置行中的单选组名称。 */
  pickerId: string;
  /** 中文：即时展示用的短预览文字。 */
  sample: string;
  /** 中文：提交用户选择，不接触字体二进制数据。 */
  onSelect: (family: string | null) => void;
}) {
  return (
    <label
      data-font-option="true"
      data-selected={selected}
      className={`flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 transition-colors ${
        selected
          ? 'bg-ui-selected-surface text-foreground'
          : 'text-muted-foreground hover:bg-accent hover:text-foreground'
      }`}
    >
      <input
        type="radio"
        name={`${pickerId}-font`}
        value={family ?? ''}
        checked={selected}
        onChange={() => onSelect(family)}
        aria-label={label}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
          selected
            ? 'border-ui-action bg-ui-action text-ui-on-action'
            : 'border-border text-transparent'
        } peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-ui-action`}
      >
        {selected ? <Check size={10} strokeWidth={3} /> : null}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-foreground">
          {label}
        </span>
        <span
          className="block truncate text-xs text-muted-foreground"
          style={{ fontFamily: toInterfaceFontStack(family) ?? undefined }}
        >
          {sample}
        </span>
      </span>
    </label>
  );
}
