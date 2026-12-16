// Vitest browser setup for Storybook tests.
import * as projectAnnotations from '../../.storybook/preview';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean })
  .IS_REACT_ACT_ENVIRONMENT = true;

// @ts-expect-error Vite /@id/ specifier is resolved at runtime.
const { setProjectAnnotations } = await import('/@id/@storybook/react-vite');

// This is an important step to apply the right configuration when testing your stories.
// More info at: https://storybook.js.org/docs/api/portable-stories/portable-stories-vitest#setprojectannotations
setProjectAnnotations([projectAnnotations]);
