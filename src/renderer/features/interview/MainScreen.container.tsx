import { useCallback, useEffect, useMemo } from 'react';
import { getInterviewReplayRuntime } from 'renderer/application/runtime/bootstrap/interviewReplayRuntime';
import { useAiRenderLifecycleDiagnostics } from 'renderer/dev/diagnostics/useAiRenderLifecycleDiagnostics';
import { useAuthSessionSettingsProps } from 'renderer/features/auth';
import { seedDemoData } from 'renderer/features/demoData';
import { SettingsAccountEntry } from 'renderer/features/settings/ui/SettingsPage/SettingsAccountEntry';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { useShortcutCacheStore } from 'renderer/store/shortcut/shortcutCacheStore';
import { MainScreenView } from './MainScreen.view';
import { useInterviewContextSessionController } from './hooks/useInterviewContextSessionController';
import { useMainScreenContainerState } from './hooks/useMainScreenContainerState';

export function MainScreenContainer() {
  useAiRenderLifecycleDiagnostics('main-screen-container');
  const state = useMainScreenContainerState();
  const auth = useAuthSessionSettingsProps();
  const openSettings = state.openSettings;
  // 中文：主菜单和设置页共用认证服务，入口节点不随 AI 流式渲染重建。
  const accountEntry = useMemo(
    () => (
      <SettingsAccountEntry
        auth={auth}
        summary="plan"
        onOpenSettings={() => openSettings({ section: 'account' })}
      />
    ),
    [auth, openSettings]
  );
  const { interviewContextEnabled } = useSettingsStore();

  // Load shortcut config on mount so the status bar can show shortcut hints
  // without requiring the user to open the settings page first.
  useEffect(() => {
    const { setConfig, setActions, setIsLoading } =
      useShortcutCacheStore.getState();
    // 中文：Preload 桥接暂不可用时仅隐藏快捷键提示，不阻断主界面启动。
    const shortcutApi = window.App?.shortcut;
    if (!shortcutApi) {
      setIsLoading(false);
      return;
    }
    (async () => {
      setIsLoading(true);
      try {
        const [cfg, acts] = await Promise.all([
          shortcutApi.getConfig(),
          shortcutApi.getAllActions(),
        ]);
        setConfig(cfg);
        setActions(acts);
      } catch {
        try {
          const defaults = await shortcutApi.getDefaults();
          setConfig(defaults);
          const acts = await shortcutApi.getAllActions();
          setActions(acts);
        } catch {
          // actions remain empty
        }
      }
    })();
    const unsubscribe = shortcutApi.onConfigChanged(cfg => {
      setConfig(cfg);
    });
    return unsubscribe;
  }, []);

  // Seed demo data on first launch
  useEffect(() => {
    seedDemoData()
      .then(seeded => {
        if (seeded) {
          getInterviewReplayRuntime().service.loadSessions();
        }
      })
      .catch(() => {
        // Seed failure is non-fatal
      });
  }, []);

  // Get interview context controller for the selected session
  const interviewContextController = useInterviewContextSessionController({
    session: state.replayState.viewState.selectedSession,
    onUpdateSession: state.replayState.onUpdateSession,
    onUpdateSessionById: state.replayState.onUpdateSessionById,
  });

  // Expose interview context state to window for E2E testing
  useEffect(() => {
    (window as any).__INTERVIEW_CTX_STATE__ = {
      resumeStatus: interviewContextController.resumeStatus,
      jobStatus: interviewContextController.jobStatus,
      resume: interviewContextController.resume,
      job: interviewContextController.jobDescription,
    };
  });

  // Session title management
  const session = state.replayState.viewState.selectedSession;
  const sessionId = session?.id;
  const sessionTitle = session?.title ?? '';
  const onUpdateSessionById = state.replayState.onUpdateSessionById;

  const onSessionTitleChange = useCallback(
    (title: string) => {
      if (sessionId) {
        onUpdateSessionById(sessionId, { title });
      }
    },
    [onUpdateSessionById, sessionId]
  );

  const onEndInterview = useCallback(() => {
    if (sessionId) {
      onUpdateSessionById(sessionId, { endedAt: Date.now() });
    }
  }, [onUpdateSessionById, sessionId]);

  // Combine controller with additional props
  const interviewContext = {
    ...interviewContextController,
    interviewContextEnabled,
    sessionTitle,
    onSessionTitleChange,
    onEndInterview,
  };

  return (
    <MainScreenView
      state={state}
      interviewContext={interviewContext}
      accountEntry={accountEntry}
    />
  );
}
