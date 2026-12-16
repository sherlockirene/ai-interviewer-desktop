// 中文：营销画布按实际访问页面加载正式页面容器，首屏只载入面试主页。
import { lazy, Suspense, type ReactNode } from 'react';
import { Route } from 'react-router-dom';
import { SettingsPageNavigationFrame } from 'renderer/app/SettingsPageNavigationFrame';

const MainPageContainer = lazy(() =>
  import('renderer/pages/MainPage.container').then(module => ({
    default: module.MainPageContainer,
  }))
);
const AboutPageContainer = lazy(() =>
  import('renderer/pages/AboutPage.container').then(module => ({
    default: module.AboutPageContainer,
  }))
);
const ReviewPlanWorkspaceContainer = lazy(() =>
  import('renderer/pages/ReviewPlanWorkspace.container').then(module => ({
    default: module.ReviewPlanWorkspaceContainer,
  }))
);
const ReviewPracticePageContainer = lazy(() =>
  import('renderer/pages/ReviewPracticePage.container').then(module => ({
    default: module.ReviewPracticePageContainer,
  }))
);
const SettingsPageContainer = lazy(() =>
  import('renderer/pages/SettingsPage.container').then(module => ({
    default: module.SettingsPageContainer,
  }))
);

const Page = ({ children }: { children: ReactNode }) => (
  <Suspense fallback={null}>{children}</Suspense>
);

/** 中文：仅在用户打开对应页面时才下载该页面的正式容器代码。 */
export const ProductStageRouteTree = (
  <Route
    path="*"
    element={
      <SettingsPageNavigationFrame
        settings={
          <Page>
            <SettingsPageContainer />
          </Page>
        }
      >
        <Route
          path="/"
          element={
            <Page>
              <MainPageContainer />
            </Page>
          }
        />
        <Route
          path="/about"
          element={
            <Page>
              <AboutPageContainer />
            </Page>
          }
        />
        <Route
          path="/review"
          element={
            <Page>
              <ReviewPlanWorkspaceContainer />
            </Page>
          }
        />
        <Route
          path="/review/plans/:planId"
          element={
            <Page>
              <ReviewPlanWorkspaceContainer />
            </Page>
          }
        />
        <Route
          path="/review/practice/:sessionId"
          element={
            <Page>
              <ReviewPracticePageContainer />
            </Page>
          }
        />
      </SettingsPageNavigationFrame>
    }
  />
);
