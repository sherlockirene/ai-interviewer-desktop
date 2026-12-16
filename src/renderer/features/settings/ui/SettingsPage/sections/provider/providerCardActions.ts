// Shared action adapters for provider cards.

export const createSelectAction = <ProviderId extends string>(
  providerId: ProviderId,
  onSelect: (providerId: ProviderId) => void
) => {
  return () => onSelect(providerId);
};

export const createRemoveAction = <ProviderId extends string>(
  providerId: ProviderId,
  onRemove: (providerId: ProviderId) => void
) => {
  return () => onRemove(providerId);
};
