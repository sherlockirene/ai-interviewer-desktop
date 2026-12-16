import type { Preview } from '@storybook/react-vite';
import '../output.tailwind.css';
import '../src/renderer/shared/ui/theme/theme.css';
import './docs.css';

export const globalTypes = {
  // 中文：兼容旧自由浏览地址；固定能力场景不读取此值。
  acceptanceScenario: { name: '旧场景链接', defaultValue: 'normal' },
  appLanguage: {
    name: 'Language',
    description: 'Application language',
    defaultValue: 'zh-CN',
    toolbar: {
      icon: 'globe',
      items: [
        { value: 'zh-CN', title: '简体中文' },
        { value: 'en', title: 'English' },
      ],
      dynamicTitle: true,
    },
  },
  accent: {
    name: '主题色',
    toolbar: {
      icon: 'paintbrush',
      items: [
        { value: 'mint', title: '薄荷绿' },
        { value: 'blue', title: '蓝色' },
        { value: 'violet', title: '紫色' },
      ],
      dynamicTitle: true,
    },
  },
  fontScale: {
    name: '字号',
    toolbar: {
      icon: 'paragraph',
      items: [90, 100, 110, 120, 130].map(value => ({
        value,
        title: `${value}%`,
      })),
      dynamicTitle: true,
    },
  },
  darkMode: {
    name: 'Theme',
    description: 'Light / Dark mode',
    defaultValue: 'dark',
    toolbar: {
      icon: 'circlehollow',
      items: [
        { value: 'light', title: 'Light Mode' },
        { value: 'dark', title: 'Dark Mode' },
      ],
      dynamicTitle: true,
    },
  },
};

const preview: Preview = {
  initialGlobals: {
    appLanguage: 'zh-CN',
    darkMode: 'dark',
    accent: 'mint',
    fontScale: 100,
  },
  parameters: {
    layout: 'fullscreen',
    controls: { disable: true },
    a11y: { test: 'todo' },
    docs: { story: { inline: false, autoplay: true, height: '800px' } },
    options: {
      storySort: {
        order: [
          '产品视觉验收',
          [
            '验收说明与覆盖矩阵',
            '完整应用',
            '面试工作台',
            '设置',
            '复习与练习',
            '关于',
          ],
        ],
      },
    },
    viewport: {
      options: {
        desktop: {
          name: '桌面 1440 × 900',
          styles: { width: '1440px', height: '900px' },
        },
        compact: {
          name: '紧凑 1024 × 768',
          styles: { width: '1024px', height: '768px' },
        },
        wide: {
          name: '宽屏 1920 × 1080',
          styles: { width: '1920px', height: '1080px' },
        },
      },
    },
  },
};

export default preview;
