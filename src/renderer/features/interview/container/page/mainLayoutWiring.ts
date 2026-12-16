// MainScreen layout wiring helpers for shell-level composition.

import { buildMainNavItems } from './mainModalRouting';

export const buildMainLayoutWiring = (input: {
  text: {
    nav: { settings: string };
  };
}) => {
  return {
    appNavItems: buildMainNavItems(input.text),
  };
};
