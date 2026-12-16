import type { Preview } from '@storybook/react-vite';
import '../output.tailwind.css';
import '../src/renderer/shared/ui/theme/theme.css';

export const globalTypes = {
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

export const decorators: Preview['decorators'] = [
  (Story, context) => {
    const root = document.documentElement;
    root.classList.toggle('dark', context.globals.darkMode === 'dark');
    return Story();
  },
];

const preview: Preview = {
  parameters: {
    layout: 'fullscreen',
    a11y: { test: 'todo' },
  },
};

export default preview;
