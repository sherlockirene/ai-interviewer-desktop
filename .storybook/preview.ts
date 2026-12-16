import type { Preview } from '@storybook/react-vite';
// import '../src/renderer/globals.css'
import '../output.tailwind.css';
import '../src/renderer/shared/ui/theme/theme.css';
// console.log('hello')
import { ensureStorybookAppMock } from '../src/renderer/dev/storybook/ensureStorybookAppMock';
import { useUserStore } from '../src/renderer/store/user/useUserStore';
// //先预置一次全局状态
// useUserStore.setState({
//   userName: 'StoryUser',
// });

ensureStorybookAppMock(window);

// 1. 定义工具栏开关
export const globalTypes = {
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

// 2. 用 Decorator 应用 .dark 类
export const decorators: Preview['decorators'] = [
  (Story, context) => {
    useUserStore.setState({ userName: 'null', avatarUrl: 'null' });
    // 如果某个故事在 parameters 里传了 initState，就覆盖
    const init = context.parameters.initUserData;
    if (init) {
      useUserStore.setState(init);
    }

    if (!context.parameters.productionThemeSync) {
      const root = document.documentElement;
      if (context.globals.darkMode === 'dark') {
        root.classList.add('dark');
      } else {
        root.classList.remove('dark');
      }
    }
    return Story();
  },
];

const preview: Preview = {
  parameters: {
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/i,
      },
    },

    a11y: {
      // 'todo' - show a11y violations in the test UI only
      // 'error' - fail CI on a11y violations
      // 'off' - skip a11y checks entirely
      test: 'todo',
    },
    initUserData: {},
  },
};

export default preview;
