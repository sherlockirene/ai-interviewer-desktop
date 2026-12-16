// MainScreen content panels for header, replay detail and status bar.
import type { ReactNode } from 'react';

import { HeaderBar } from 'renderer/shared/ui/HeaderBar/HeaderBar';
import { MAIN_SCREEN_TEXT } from '../../text/mainScreenText';

type MainScreenPanelsProps = {
  shouldShowHeaderBar: boolean;
  title: string;
  description: string;
  detailPanel: ReactNode;
  className?: string;
};

export const MainScreenPanels = ({
  shouldShowHeaderBar,
  title,
  description,
  detailPanel,
  className,
}: MainScreenPanelsProps) => {
  return (
    <div
      data-testid="main-panels"
      className={[
        'flex min-h-0 min-w-0 w-full flex-col',
        shouldShowHeaderBar ? '' : 'pt-2',
        className ?? '',
      ].join(' ')}
    >
      {shouldShowHeaderBar ? (
        <HeaderBar
          title={title}
          description={description}
          appNavItems={[
            { label: MAIN_SCREEN_TEXT.nav.reviewPlan, to: '/review' },
          ]}
          navigationItems={[]}
        />
      ) : null}
      {detailPanel}
    </div>
  );
};
