// Rules for settings provider cards.

export const canRemoveProviderBySource = (input: {
  sourceCapabilities: { byok: boolean; server: boolean };
}) => {
  return input.sourceCapabilities.byok;
};
