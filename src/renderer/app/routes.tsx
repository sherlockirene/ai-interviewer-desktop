import { Suspense, lazy } from 'react';
import { Route } from 'react-router-dom';

import { Router } from 'lib/electron-router-dom';

import { DevOnlyTestPage } from '../dev/smoke/pages/DevOnlyTestPage';
import { AboutPageContainer } from '../pages/AboutPage.container';
import { MainPageContainer } from '../pages/MainPage.container';
import { ReviewPlanWorkspaceContainer } from '../pages/ReviewPlanWorkspace.container';
import { ReviewPracticePageContainer } from '../pages/ReviewPracticePage.container';
import { SettingsPageContainer } from '../pages/SettingsPage.container';
import { SettingsPageNavigationFrame } from './SettingsPageNavigationFrame';
import { SoftwareTrialGate } from './SoftwareTrialGate';

const rendererEnvironment = import.meta.env;
const isDevOnlyTestEnabled =
  rendererEnvironment?.DEV === true &&
  (rendererEnvironment.VITE_DEV_ONLY_TEST === 'true' ||
    globalThis.process?.env?.DEV_ONLY_TEST === 'true');
const isPerformanceDemoEnabled = rendererEnvironment?.DEV === true;
const PerformanceIsolationDemoPage = isPerformanceDemoEnabled
  ? lazy(() =>
      import('../dev/performance/PerformanceIsolationDemoPage').then(
        module => ({ default: module.PerformanceIsolationDemoPage })
      )
    )
  : null;

/** 中文：正式 Electron 路由与完整应用 Story 共用同一份页面树。 */
export const AppRouteTree = (
  <Route
    path="*"
    element={
      <SoftwareTrialGate>
        <SettingsPageNavigationFrame settings={<SettingsPageContainer />}>
          <Route path="/" element={<MainPageContainer />} />
          <Route path="/about" element={<AboutPageContainer />} />
          <Route path="/review" element={<ReviewPlanWorkspaceContainer />} />
          <Route
            path="/review/plans/:planId"
            element={<ReviewPlanWorkspaceContainer />}
          />
          <Route
            path="/review/practice/:sessionId"
            element={<ReviewPracticePageContainer />}
          />
          {isDevOnlyTestEnabled ? (
            <Route path="/dev/dev-only-test" element={<DevOnlyTestPage />} />
          ) : null}
          {isPerformanceDemoEnabled && PerformanceIsolationDemoPage ? (
            <Route
              path="/dev/ai-performance-demo"
              element={<PerformanceIsolationDemoPage />}
            />
          ) : null}
        </SettingsPageNavigationFrame>
      </SoftwareTrialGate>
    }
  />
);

/** 中文：正式程序只在共享页面树外包 Electron Router 和异步边界。 */
export function AppRoutes() {
  return (
    <Suspense fallback={null}>
      <Router main={AppRouteTree} />
    </Suspense>
  );
}
