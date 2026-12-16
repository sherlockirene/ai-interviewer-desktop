// 中文：主页仅保留关于与业务确认弹窗；设置由独立页面承载。
import type { ReactNode } from 'react';

import { Modal } from 'renderer/shared/ui/Modal/Modal';

type MainScreenDialogsProps = {
  activeModal: 'about' | null;
  closeLabel: string;
  aboutTitle: string;
  aboutAria: string;
  aboutTestId: string;
  aboutContent: ReactNode;
  onClose: () => void;
  /** 由主屏幕统一挂载的业务确认弹框。 */
  replayConfirmationDialog?: ReactNode;
};

export const MainScreenDialogs = ({
  activeModal,
  closeLabel,
  aboutTitle,
  aboutAria,
  aboutTestId,
  aboutContent,
  onClose,
  replayConfirmationDialog,
}: MainScreenDialogsProps) => {
  return (
    <>
      <Modal
        isOpen={activeModal === 'about'}
        title={aboutTitle}
        ariaLabel={aboutAria}
        closeLabel={closeLabel}
        testId={aboutTestId}
        onClose={onClose}
      >
        {aboutContent}
      </Modal>
      {replayConfirmationDialog}
    </>
  );
};
