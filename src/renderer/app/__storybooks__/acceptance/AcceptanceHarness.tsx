// 中文：唯一全量验收入口，使用正式应用根、路由树、页面容器与主题同步。
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  RouterProvider,
  createMemoryRouter,
  createRoutesFromElements,
} from 'react-router-dom';
import { installFullApplicationAcceptanceRuntime } from 'renderer/dev/storybook/fullApplicationAcceptanceRuntime';
import type { FullApplicationAcceptanceScenario } from 'renderer/dev/storybook/fullApplicationAcceptanceScenarios';
import { EULA_VERSION } from 'renderer/features/legal/eula/eulaAcceptance';
import { normalizeInterfaceFontScale } from 'renderer/shared/ui/theme/interfaceTypography';
import { useSettingsStore } from 'renderer/store/settings/useSettingsStore';
import { AppRoot } from '../../AppRoot';
import { AppRouteTree } from '../../routes';

type AcceptanceMode = 'light' | 'dark';

export type AcceptanceHarnessProps = {
  /** 中文：读取现有 Storybook 明暗工具栏，但通过正式设置 Store 应用主题。 */
  mode: AcceptanceMode;
  /** 中文：重新安装内存桥接后进入所选验收状态，不改变正式产品配置。 */
  scenario: FullApplicationAcceptanceScenario;
  /** 中文：正式页面直达位置。 */
  route?: string;
  /** 中文：复习列表的外部读取结果。 */
  reviewPlanState?: 'normal' | 'empty' | 'load-failed';
  /** 中文：通过正式设置应用主题色。 */
  accent?: 'mint' | 'blue' | 'violet';
  /** 中文：通过正式设置应用全局字号。 */
  fontScale?: number;
  /** 中文：首次挂载前设置界面语言，保证本地化代理按目标语言首次渲染。 */
  language?: 'zh-CN' | 'en';
};

export function AcceptanceHarness({
  mode,
  scenario,
  route = '/',
  reviewPlanState = 'normal',
  accent = 'mint',
  fontScale = 100,
  language = 'zh-CN',
}: AcceptanceHarnessProps) {
  const [ready, setReady] = useState(false);
  const [failure, setFailure] = useState<Error | null>(null);
  const initialModeRef = useRef(mode);
  const initialScenarioRef = useRef(scenario);
  const initialLanguageRef = useRef(language);
  const cleanupRuntimeRef = useRef<(() => void) | null>(null);
  const router = useMemo(
    () =>
      createMemoryRouter(createRoutesFromElements(AppRouteTree), {
        initialEntries: [route],
      }),
    [route]
  );

  useEffect(() => {
    let mounted = true;
    const controller = new AbortController();
    void (async () => {
      const cleanupRuntime = await installFullApplicationAcceptanceRuntime(
        window,
        {
          signal: controller.signal,
          scenario: initialScenarioRef.current,
          reviewPlanState,
          initialSettings: {
            themePreferences: { mode: initialModeRef.current, accent },
            uiFontScale: normalizeInterfaceFontScale(fontScale),
            language: initialLanguageRef.current,
            acceptedEulaVersion: EULA_VERSION,
          },
        }
      );
      if (!mounted) {
        cleanupRuntime();
        return;
      }
      cleanupRuntimeRef.current = cleanupRuntime;
      setReady(true);
    })().catch(error => {
      // 中文：初始化失败由外层 Storybook 错误界面呈现，不伪装成业务异常。
      if (mounted)
        setFailure(error instanceof Error ? error : new Error(String(error)));
    });

    return () => {
      mounted = false;
      router.dispose();
      // 中文：无需等待夹具完成；子组件清理后立即取消尚在准备中的环境。
      queueMicrotask(() => controller.abort());
      /** 中文：先让正式页面子组件完成快捷键等副作用清理，再恢复全局 App 桥。 */
      const cleanupRuntime = cleanupRuntimeRef.current;
      cleanupRuntimeRef.current = null;
      if (cleanupRuntime) queueMicrotask(cleanupRuntime);
    };
  }, [router]);

  useEffect(() => {
    if (!ready) return;
    useSettingsStore.getState().setThemePreferences({ mode, accent });
    useSettingsStore
      .getState()
      .setUiFontScale(normalizeInterfaceFontScale(fontScale));
  }, [mode, accent, fontScale, ready]);

  if (failure) throw failure;
  return ready ? <AppRoot routes={<RouterProvider router={router} />} /> : null;
}
