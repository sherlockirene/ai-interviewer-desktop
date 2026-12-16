import { setProjectAnnotations } from '@storybook/react-vite';
import * as projectAnnotations from './preview';

(
  globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;
/** 中文：串行复验明暗组合，不更改正式应用或交互场景的默认外观。 */
setProjectAnnotations([
  projectAnnotations,
  {
    initialGlobals: {
      darkMode: import.meta.env.ACCEPTANCE_MODE === 'light' ? 'light' : 'dark',
    },
  },
]);
