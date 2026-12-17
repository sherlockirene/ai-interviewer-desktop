import type { AcceptanceReadyTarget } from 'renderer/dev/storybook/acceptancePreparation';
// 中文：执行有限的准备操作，产品状态始终来自正式路由、组件与数据接口。
import type { AcceptanceScene } from 'renderer/dev/storybook/fullApplicationAcceptanceMatrix';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { prepareInterviewScene } from './prepareInterviewScene';

export async function prepareAcceptanceScene(
  /** 中文：当前生产应用画布。 */ canvasElement: HTMLElement,
  /** 中文：矩阵登记的状态与准备操作。 */ scene: AcceptanceScene,
  /** 中文：通过正式设置生效的外观模式。 */ mode: 'light' | 'dark',
  /** 当前 Full Application 的演示资料语言。 */ language:
    | 'zh-CN'
    | 'en' = 'zh-CN'
) {
  const canvas = within(canvasElement);
  await waitFor(() =>
    expect(document.documentElement.dataset.themeMode).toBe(mode)
  );
  const waitForTarget = async (target: AcceptanceReadyTarget) => {
    if (target.kind === 'heading')
      await canvas.findByRole('heading', { name: target.name });
    else if (target.kind === 'text') await canvas.findByText(target.name);
    else
      await waitFor(() =>
        expect(canvasElement.querySelector(target.selector)).not.toBeNull()
      );
  };
  const openNotificationInbox = async () => {
    await userEvent.click(
      await canvas.findByRole('button', {
        name: /打开通知|Open notifications/,
      })
    );
    return canvas.findByRole('dialog', { name: /通知|Notifications/ });
  };
  const preparation = scene.preparation;
  switch (preparation.kind) {
    case 'local-model-notice': {
      const notificationDialog = await openNotificationInbox();
      await expect(
        await within(notificationDialog).findByRole('button', {
          name: /查看可选功能|View available features/,
        })
      ).toBeInTheDocument();
      break;
    }
    case 'local-model-picker': {
      const notificationDialog = await openNotificationInbox();
      await userEvent.click(
        await within(notificationDialog).findByRole('button', {
          name: /查看可选功能|View available features/,
        })
      );
      // 中文：正式 Modal 使用 window portal，Storybook 的画布查询范围不包含该节点。
      const documentCanvas = within(document.body);
      const dialog = await documentCanvas.findByRole('dialog', {
        name: /选择需要下载的本地模型|Choose local features to download/,
      });
      const ocrModel = within(dialog).getByRole('combobox', {
        name: /截图识字模型|Screenshot text recognition model/,
      });
      await expect(ocrModel).toHaveValue('local-ppocr');
      expect(ocrModel.querySelectorAll('option')).toHaveLength(2);
      const banners = canvasElement.querySelectorAll(
        '[data-testid="notification-banner-item"]'
      );
      await expect(banners).toHaveLength(1);
      await expect(banners[0]).toHaveTextContent(
        /当前没有可用的 OCR 服务|No usable OCR service is selected/i
      );
      break;
    }
    case 'question-speech': {
      await canvas.findByRole('switch', {
        name: /自动朗读题目|Read questions automatically/,
      });
      await waitFor(() =>
        expect(
          canvasElement
            .querySelector('[data-question-speech]')
            ?.getAttribute('data-question-speech')
        ).toBe('playing')
      );
      await userEvent.click(
        await canvas.findByRole('button', { name: /停止朗读|Stop reading/ })
      );
      await waitFor(() =>
        expect(
          canvasElement.querySelector('[data-question-speech="stopped"]')
        ).not.toBeNull()
      );
      break;
    }
    case 'interview':
      await prepareInterviewScene(
        canvasElement,
        scene.scenario,
        mode,
        language
      );
      break;
    case 'settings': {
      const button = await canvas.findByTestId(
        `settings-section-nav-${preparation.section}`
      );
      await userEvent.click(button);
      await expect(button).toHaveAttribute('aria-selected', 'true');
      if (preparation.domain) {
        const domain =
          preparation.domain === 'ai' ? 'text' : preparation.domain;
        const tab = await canvas.findByTestId(
          `settings-provider-tab-${domain}`
        );
        await userEvent.click(tab);
        await expect(tab).toHaveAttribute('aria-selected', 'true');
      }
      if (preparation.ready) await waitForTarget(preparation.ready);
      break;
    }
    case 'ready': {
      await waitForTarget(preparation.target);
      break;
    }
    default: {
      const unsupported: never = preparation;
      throw new Error(`未支持的准备操作：${JSON.stringify(unsupported)}`);
    }
  }
}
