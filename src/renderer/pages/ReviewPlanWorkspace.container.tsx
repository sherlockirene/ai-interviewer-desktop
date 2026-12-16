// 复习计划目录、明确路由与已验收工作区壳的业务编排。
import * as React from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { getReviewPlanRuntime } from 'renderer/application/runtime/bootstrap/reviewPlanRuntime';
import { useNotificationState } from 'renderer/features/interview';
import {
  ReviewPlanDeleteDialog,
  type ReviewPlanLibraryBatchActionId,
  type ReviewPlanLibraryGroupId,
  ReviewPlanOverviewContainer,
  ReviewPlanWorkspaceShell,
  ReviewPlanWorkspaceState,
  buildReviewPlanWorkspaceModel,
  useReviewPlanWorkspaceLoad,
} from 'renderer/features/reviewPlan';
import { NotificationHost } from 'renderer/shared/ui/NotificationHost/NotificationHost';
import { normalizeSettingsNavigationTarget } from 'shared/settingsNavigationTarget';

const WIDTH_KEY = 'review-plan-workspace-sidebar-width';
const COLLAPSED_KEY = 'review-plan-workspace-sidebar-collapsed';

const POLICY_LOAD_ERROR_COPY = {
  review_plan_policy_invalid: {
    title: '复习计划策略数据损坏',
    description:
      '阶段策略数据损坏，应用不会按旧规则继续执行。请重新加载后再试。',
  },
  review_plan_policy_version_unsupported: {
    title: '复习计划策略版本不受支持',
    description: '当前阶段策略版本不受支持，请重新加载后再试。',
  },
} as const;

/** 复习计划管理工作区的真实页面容器。 */
export const ReviewPlanWorkspaceContainer = () => {
  const facade = React.useMemo(() => getReviewPlanRuntime().facade, []);
  const notificationState = useNotificationState();
  const { plans, bundlesByPlanId, generationJobs, loading, error, reload } =
    useReviewPlanWorkspaceLoad(facade);
  const { planId } = useParams<{ planId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = React.useState('');
  const [sidebarCollapsed, setSidebarCollapsed] = React.useState(
    () => localStorage.getItem(COLLAPSED_KEY) === 'true'
  );
  const [sidebarWidth, setSidebarWidth] = React.useState(() =>
    Number(localStorage.getItem(WIDTH_KEY) ?? 22)
  );
  const [bulkMode, setBulkMode] = React.useState(false);
  const [selectedPlanIds, setSelectedPlanIds] = React.useState<string[]>([]);
  const [expandedGroupIds, setExpandedGroupIds] = React.useState<
    ReviewPlanLibraryGroupId[]
  >([]);
  const [groupPages, setGroupPages] = React.useState<
    Partial<Record<ReviewPlanLibraryGroupId, number>>
  >({});
  const [deletePlanIds, setDeletePlanIds] = React.useState<string[]>([]);
  const [deleting, setDeleting] = React.useState(false);
  const [deleteError, setDeleteError] = React.useState<string>();

  React.useEffect(() => {
    if (location.pathname !== '/review') return;
    const query = new URLSearchParams(location.search);
    const legacyPlanId = query.get('planId');
    if (!legacyPlanId) return;
    const jobId = query.get('jobId');
    navigate(
      `/review/plans/${encodeURIComponent(legacyPlanId)}${
        jobId ? `?jobId=${encodeURIComponent(jobId)}` : ''
      }`,
      { replace: true }
    );
  }, [location.pathname, location.search, navigate]);

  React.useEffect(() => {
    if (loading || error || plans.length === 0) return;
    if (planId && plans.some(plan => plan.id === planId)) return;
    const preferred =
      plans.find(plan => plan.status !== 'archived') ?? plans[0];
    if (preferred)
      navigate(`/review/plans/${encodeURIComponent(preferred.id)}`, {
        replace: true,
      });
  }, [error, loading, navigate, planId, plans]);

  const library = buildReviewPlanWorkspaceModel({
    plans,
    bundlesByPlanId,
    selectedPlanId: planId,
    searchQuery,
    sidebarCollapsed,
    bulkMode,
    selectedPlanIds,
    expandedGroupIds,
    groupPages,
  });

  const selectPlan = (/** 要打开的计划标识。 */ id: string) =>
    navigate(`/review/plans/${encodeURIComponent(id)}`);

  const changeStatus = async (
    /** 要更新的计划标识集合。 */ ids: string[],
    /** 生命周期动作。 */ action: Exclude<
      ReviewPlanLibraryBatchActionId,
      'delete'
    >
  ) => {
    for (const id of ids) {
      if (action === 'archive') await facade.archivePlan(id, Date.now());
      else if (action === 'restore') await facade.restorePlan(id, Date.now());
      else
        await facade.updatePlanStatus(
          id,
          action === 'pause' ? 'paused' : 'active',
          Date.now()
        );
    }
    setSelectedPlanIds([]);
    await reload();
  };

  const overview = loading ? (
    <ReviewPlanWorkspaceState
      actionLabel="正在加载"
      description="正在恢复计划目录和当前总览。"
      onAction={() => undefined}
      status="load_failed"
      title="正在加载复习计划"
    />
  ) : error ? (
    <ReviewPlanWorkspaceState
      actionLabel="重新加载"
      description={
        error === 'load_failed'
          ? '计划目录暂时无法读取，已有卡片和成长记录不会受影响。'
          : POLICY_LOAD_ERROR_COPY[error].description
      }
      onAction={() => void reload()}
      status="load_failed"
      title={
        error === 'load_failed'
          ? '复习计划加载失败'
          : POLICY_LOAD_ERROR_COPY[error].title
      }
    />
  ) : plans.length === 0 ? (
    <ReviewPlanWorkspaceState
      actionLabel="返回面试创建计划"
      description="完成整轮复盘后，可从推荐方向创建第一份复习计划。"
      onAction={() => navigate('/')}
      status="no_plan"
      title="还没有复习计划"
    />
  ) : planId ? (
    <ReviewPlanOverviewContainer
      embedded
      onOpenPractice={request => {
        void (async () => {
          const service = getReviewPlanRuntime().createPracticeSessionService();
          const resumed =
            request.kind === 'resume'
              ? await service.resume(request.planId)
              : null;
          let practiceSession =
            resumed ??
            (await service.start({
              planId: request.planId,
              planVersionId: request.planVersionId,
              practiceMode: request.practiceMode,
              orderedCardIds: request.orderedCardIds,
              orderedQueueItems: request.orderedQueueItems,
              replaceActive: request.kind !== 'resume',
            }));
          if (
            request.currentAttemptId &&
            practiceSession.currentAttemptId !== request.currentAttemptId
          ) {
            practiceSession = await service.saveCurrentAttempt(
              practiceSession,
              request.currentAttemptId
            );
          }
          navigate(
            `/review/practice/${encodeURIComponent(practiceSession.sessionId)}`
          );
        })();
      }}
      onSelectPlan={selectPlan}
      selectedPlanId={planId}
    />
  ) : null;

  return (
    <>
      <ReviewPlanWorkspaceShell
        library={library}
        onArchivePlan={id => void changeStatus([id], 'archive')}
        onBatchAction={action => {
          if (action === 'delete') setDeletePlanIds(selectedPlanIds);
          else void changeStatus(selectedPlanIds, action);
        }}
        onChangeGroupPage={(groupId, page) =>
          setGroupPages(current => ({ ...current, [groupId]: page }))
        }
        onCreatePlan={() => navigate('/')}
        onExpandGroup={groupId =>
          setExpandedGroupIds(current =>
            current.includes(groupId)
              ? current.filter(value => value !== groupId)
              : [...current, groupId]
          )
        }
        onOpenSettings={() => navigate('/settings')}
        onRequestDeletePlans={setDeletePlanIds}
        onRestorePlan={id => void changeStatus([id], 'restore')}
        onRetryPlan={id => {
          const job = generationJobs
            .filter(
              item =>
                item.planId === id &&
                (item.status === 'failed' || item.status === 'cancelled')
            )
            .sort((left, right) => right.updatedAt - left.updatedAt)[0];
          if (!job) return;
          void getReviewPlanRuntime()
            .createService()
            .retryGenerationJob(job.id)
            .then(handle => {
              navigate(
                `/review/plans/${encodeURIComponent(handle.planId)}?jobId=${encodeURIComponent(handle.jobId)}`
              );
              void reload();
              void handle.completion.finally(() => reload());
            });
        }}
        onReturnToInterview={() => navigate('/')}
        onSearchChange={setSearchQuery}
        onSelectGroup={groupId => {
          const option = library.selection.groupOptions.find(
            item => item.groupId === groupId
          );
          setSelectedPlanIds(option?.planIds ?? []);
        }}
        onSelectPlan={selectPlan}
        onSidebarWidthChange={width => {
          setSidebarWidth(width);
          localStorage.setItem(WIDTH_KEY, String(width));
        }}
        onToggleBulkMode={() => {
          setBulkMode(current => !current);
          setSelectedPlanIds([]);
        }}
        onTogglePlanSelection={id =>
          setSelectedPlanIds(current =>
            current.includes(id)
              ? current.filter(value => value !== id)
              : [...current, id]
          )
        }
        onToggleSelectAllMatching={() =>
          setSelectedPlanIds(
            library.selection.allMatchingSelected
              ? []
              : library.selection.matchingPlanIds
          )
        }
        onToggleSidebar={() => {
          setSidebarCollapsed(current => {
            localStorage.setItem(COLLAPSED_KEY, String(!current));
            return !current;
          });
        }}
        overview={overview}
        sidebarWidthPercent={sidebarWidth}
      />
      <ReviewPlanDeleteDialog
        errorMessage={deleteError}
        isDeleting={deleting}
        isOpen={deletePlanIds.length > 0}
        onCancel={() => {
          setDeleteError(undefined);
          setDeletePlanIds([]);
        }}
        onConfirm={async () => {
          if (deleting) return;
          setDeleting(true);
          setDeleteError(undefined);
          try {
            for (const id of deletePlanIds) await facade.deletePlan(id);
            const next = plans.find(plan => !deletePlanIds.includes(plan.id));
            setDeletePlanIds([]);
            setSelectedPlanIds([]);
            navigate(
              next ? `/review/plans/${encodeURIComponent(next.id)}` : '/review'
            );
            await reload();
          } catch {
            setDeleteError('计划删除失败，卡片和成长记录未受影响，请重试。');
          } finally {
            setDeleting(false);
          }
        }}
        planTitle={
          deletePlanIds.length === 1
            ? (bundlesByPlanId.get(deletePlanIds[0])?.version.title ?? '此计划')
            : `${deletePlanIds.length} 份计划`
        }
      />
      <NotificationHost
        isInterviewBusy={false}
        messages={notificationState.messages}
        onAction={({ actionId, messageId }) => {
          if (actionId !== 'open_settings' && actionId !== 'go_login') return;
          const message = notificationState.messages.find(
            item => item.id === messageId
          );
          navigate('/settings', {
            state: {
              settingsTarget:
                actionId === 'go_login'
                  ? { section: 'account' }
                  : message?.action?.settingsTarget
                    ? normalizeSettingsNavigationTarget(
                        message.action.settingsTarget
                      )
                    : null,
            },
          });
          notificationState.dismiss(messageId);
        }}
        onDismiss={notificationState.dismiss}
        onPauseAutoDismiss={notificationState.pauseAutoDismiss}
        onResumeAutoDismiss={notificationState.resumeAutoDismiss}
      />
    </>
  );
};
