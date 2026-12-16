import {
  AudioLines,
  BookOpen,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Cpu,
  Keyboard,
  Loader2,
  Search,
  SlidersHorizontal,
  UserRound,
  X,
} from 'lucide-react';
// 中文：整页设置的独立 Storybook 视觉原型，不接入正式设置或账户。
import { useEffect, useRef, useState } from 'react';
import {
  SettingsWorkspaceAiPreview,
  type WorkspaceAiTab,
} from './SettingsWorkspaceAiPreview';
import { SettingsWorkspacePreviewRow } from './SettingsWorkspacePreviewRow';
import {
  PREVIEW_CATEGORIES,
  PREVIEW_GROUPS,
  type PreviewCategoryId,
  type PreviewGroup,
  type PreviewSetting,
  PREVIEW_TEXT as TEXT,
} from './settingsWorkspacePreviewData';
import './SettingsWorkspacePreview.css';

/** 中文：分类沿用项目已有图标库，不新增视觉依赖。 */
const CATEGORY_ICONS = {
  general: SlidersHorizontal,
  ai: Cpu,
  voice: AudioLines,
  memory: BookOpen,
  shortcuts: Keyboard,
  advanced: CircleHelp,
  account: UserRound,
};
/** 中文：预览入口参数控制初始分类及异常、加载展示。 */
export interface SettingsWorkspacePreviewProps {
  /** 中文：初始展示的分类。 */
  initialCategory?: PreviewCategoryId;
  /** 中文：模拟系统音频权限异常。 */
  permissionIssue?: boolean;
  /** 中文：仅用于账户页面的演示状态。 */
  accountState?: 'ready' | 'loading' | 'error';
  /** 中文：仅供 Storybook 对比 AI 能力导航样式。 */
  aiNavigationStyle?: 'default' | 'compact-icons';
}

export const SettingsWorkspacePreview = ({
  initialCategory = 'general',
  permissionIssue = false,
  accountState = 'ready',
  aiNavigationStyle = 'default',
}: SettingsWorkspacePreviewProps) => {
  const [category, setCategory] = useState<PreviewCategoryId>(initialCategory);
  const [query, setQuery] = useState('');
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  // 中文：原型状态仅存在内存；所有分类读取同一份示例设置，不写正式 Store。
  const [values, setValues] = useState<
    Record<string, string | number | boolean>
  >(() =>
    Object.fromEntries(
      PREVIEW_GROUPS.flatMap(group =>
        group.settings.map(setting => [setting.id, setting.initial])
      )
    )
  );
  const [accountStatus, setAccountStatus] = useState(accountState);
  const [loggedIn, setLoggedIn] = useState(true);
  const [permissionHelp, setPermissionHelp] = useState(false);
  const [aiTab, setAiTab] = useState<WorkspaceAiTab>('text');
  const contentRef = useRef<HTMLElement>(null);
  const currentCategory =
    PREVIEW_CATEGORIES.find(item => item.id === category) ??
    PREVIEW_CATEGORIES[0];
  const matches = PREVIEW_GROUPS.flatMap(group =>
    group.settings
      .filter(setting =>
        `${setting.label} ${setting.help ?? ''} ${group.title}`
          .toLowerCase()
          .includes(query.trim().toLowerCase())
      )
      .map(setting => ({ group, setting }))
  );

  useEffect(() => {
    const content = contentRef.current;
    const row = highlighted
      ? content?.querySelector<HTMLElement>(
          `[data-testid="setting-${highlighted}"]`
        )
      : null;
    if (row) row.scrollIntoView?.({ block: 'nearest' });
    else if (content) content.scrollTop = 0;
  }, [category, highlighted]);

  /** 中文：点击导航只切换原型视图，不重置用户刚刚演示的设置值。 */
  const navigate = (/** 中文：目标分类。 */ id: PreviewCategoryId) => {
    setCategory(id);
    setQuery('');
    setHighlighted(null);
  };
  /** 中文：搜索结果定位对应设置，并主动展开精细分组。 */
  const locate = (
    /** 中文：命中的分组。 */ group: PreviewGroup,
    /** 中文：命中的设置项。 */ setting: PreviewSetting
  ) => {
    setCategory(group.category);
    setQuery('');
    setHighlighted(setting.id);
    if (group.advanced)
      setExpanded(current => ({ ...current, [group.id]: true }));
    if (group.category === 'ai') setAiTab('embedding');
  };
  /** 中文：相同设置行复用一个展示入口。 */
  const renderGroup = (/** 中文：当前分组定义。 */ group: PreviewGroup) => {
    const customized = group.settings.some(
      setting => values[setting.id] !== setting.initial
    );
    const isExpanded = !group.advanced || expanded[group.id];
    return (
      <section
        key={group.id}
        className={`sw-group${group.advanced ? ' sw-fine-group' : ''}`}
      >
        {group.advanced ? (
          <button
            className="sw-disclosure"
            type="button"
            aria-expanded={Boolean(isExpanded)}
            aria-controls={`sw-group-${group.id}`}
            onClick={() =>
              setExpanded(current => ({
                ...current,
                [group.id]: !current[group.id],
              }))
            }
          >
            <span>
              {isExpanded ? (
                <ChevronDown size={15} />
              ) : (
                <ChevronRight size={15} />
              )}
              {group.title}
            </span>
            <span className={customized ? 'sw-customized' : ''}>
              {customized ? TEXT.customized : group.summary}
            </span>
          </button>
        ) : (
          <h2>{group.title}</h2>
        )}
        {isExpanded ? (
          <div className="sw-rows" id={`sw-group-${group.id}`}>
            {group.settings.map(setting => (
              <SettingsWorkspacePreviewRow
                key={setting.id}
                setting={setting}
                value={values[setting.id]}
                highlighted={highlighted === setting.id}
                onChange={value =>
                  setValues(current => ({ ...current, [setting.id]: value }))
                }
              />
            ))}
          </div>
        ) : null}
      </section>
    );
  };

  return (
    <div
      className={`sw-stage${aiNavigationStyle === 'compact-icons' ? ' sw-stage--compact-ai-nav' : ''}`}
    >
      <div className="sw-window">
        <aside className="sw-sidebar" aria-label={TEXT.title}>
          <div className="sw-brand">
            <SlidersHorizontal size={18} />
            <span>
              {TEXT.app}
              <small>{TEXT.title}</small>
            </span>
          </div>
          <div className="sw-search">
            <Search size={15} />
            <input
              type="search"
              aria-label={TEXT.search}
              placeholder={TEXT.search}
              value={query}
              onChange={event => setQuery(event.target.value)}
            />
            {query ? (
              <button
                type="button"
                aria-label={TEXT.clearSearch}
                onClick={() => setQuery('')}
              >
                <X size={13} />
              </button>
            ) : null}
          </div>
          <nav className="sw-nav">
            {PREVIEW_CATEGORIES.filter(item => item.id !== 'account').map(
              item => {
                const Icon = CATEGORY_ICONS[item.id];
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-label={item.label}
                    aria-current={
                      !query && category === item.id ? 'page' : undefined
                    }
                    onClick={() => navigate(item.id)}
                  >
                    <Icon size={17} />
                    <span>{item.label}</span>
                    {permissionIssue && item.id === 'voice' ? (
                      <span className="sw-issue-dot" />
                    ) : null}
                  </button>
                );
              }
            )}
          </nav>
          <button
            type="button"
            className="sw-account-nav"
            aria-label={PREVIEW_CATEGORIES[6].label}
            aria-current={!query && category === 'account' ? 'page' : undefined}
            onClick={() => navigate('account')}
          >
            <span className="sw-avatar">
              <UserRound size={18} />
            </span>
            <span>
              {loggedIn ? TEXT.accountName : TEXT.signedOut}
              <small>{loggedIn ? TEXT.accountPlan : TEXT.login}</small>
            </span>
            <ChevronRight size={14} />
          </button>
        </aside>
        <main className="sw-content" ref={contentRef}>
          <header className="sw-page-header">
            <h1>{query ? TEXT.searchTitle : currentCategory.label}</h1>
            <p>
              {query ? TEXT.searchDescription : currentCategory.description}
            </p>
          </header>
          {/* 中文：模型演示保持挂载，分类导航不会丢失刚修改的演示参数。 */}
          <div hidden={Boolean(query) || category !== 'ai'}>
            <SettingsWorkspaceAiPreview
              tab={aiTab}
              onTabChange={setAiTab}
              navigationStyle={aiNavigationStyle}
            />
          </div>
          {query ? (
            <div className="sw-search-results">
              {matches.length ? (
                matches.map(({ group, setting }) => (
                  <button
                    type="button"
                    key={setting.id}
                    onClick={() => locate(group, setting)}
                  >
                    <span>
                      {setting.label}
                      <small>
                        {
                          PREVIEW_CATEGORIES.find(
                            item => item.id === group.category
                          )?.label
                        }{' '}
                        · {group.title}
                      </small>
                    </span>
                    <ChevronRight size={15} />
                  </button>
                ))
              ) : (
                <div className="sw-empty">
                  <Search size={24} />
                  <h2>{TEXT.noResults}</h2>
                  <p>{TEXT.noResultsHelp}</p>
                </div>
              )}
            </div>
          ) : (
            <>
              {category === 'voice' ? (
                <section className="sw-service-link">
                  <div>
                    <strong>{TEXT.voiceServiceTitle}</strong>
                    <p>{TEXT.voiceServiceHint}</p>
                  </div>
                  <button
                    type="button"
                    className="sw-button"
                    onClick={() => {
                      navigate('ai');
                      setAiTab('stt');
                    }}
                  >
                    {TEXT.voiceServiceAction}
                    <ChevronRight size={14} />
                  </button>
                </section>
              ) : null}
              {category === 'voice' && permissionIssue ? (
                <div className="sw-warning" role="alert">
                  <CircleHelp size={18} />
                  <div>
                    <strong>{TEXT.permissionTitle}</strong>
                    <p>{TEXT.permissionDescription}</p>
                    <button
                      type="button"
                      onClick={() => setPermissionHelp(current => !current)}
                    >
                      {TEXT.permissionAction}
                      <ChevronRight size={12} />
                    </button>
                    {permissionHelp ? <p>{TEXT.permissionHelp}</p> : null}
                  </div>
                </div>
              ) : null}
              {category === 'account' && accountStatus !== 'ready' ? (
                <div
                  className="sw-account-state"
                  role={accountStatus === 'loading' ? 'status' : 'alert'}
                >
                  {accountStatus === 'loading' ? (
                    <>
                      <Loader2 size={20} className="sw-loading" />
                      {TEXT.accountLoading}
                    </>
                  ) : (
                    <>
                      <CircleHelp size={20} />
                      {TEXT.accountError}
                      <button
                        className="sw-button"
                        type="button"
                        onClick={() => setAccountStatus('ready')}
                      >
                        {TEXT.retry}
                      </button>
                    </>
                  )}
                </div>
              ) : null}
              {category !== 'ai' &&
              (category !== 'account' ||
                (accountStatus === 'ready' && loggedIn))
                ? PREVIEW_GROUPS.filter(
                    group => group.category === category
                  ).map(renderGroup)
                : null}
              {category === 'voice' ? (
                <p className="sw-footnote">{TEXT.voiceSourceHint}</p>
              ) : null}
              {category === 'account' && accountStatus === 'ready' ? (
                <div className="sw-account-action">
                  {!loggedIn ? <p>{TEXT.signedOut}</p> : null}
                  <button
                    className="sw-button"
                    type="button"
                    onClick={() => setLoggedIn(current => !current)}
                  >
                    {loggedIn ? TEXT.logout : TEXT.login}
                  </button>
                </div>
              ) : null}
            </>
          )}
        </main>
      </div>
      <p className="sw-preview-hint">{TEXT.previewHint}</p>
    </div>
  );
};
