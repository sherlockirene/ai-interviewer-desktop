// Modal routing helpers used by MainScreen page composition.

export const MODAL_TEST_IDS = {
  about: 'about-modal',
} as const;

export const buildMainNavItems = (text: {
  nav: { settings: string };
}) => {
  return [{ id: 'settings', label: text.nav.settings }];
};

export const shouldShowMainHeader = (input: {
  title: string;
  description: string;
}) => {
  return input.title.trim().length > 0 || input.description.trim().length > 0;
};
