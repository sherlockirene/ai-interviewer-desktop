import { createContext, useContext } from 'react';
import type { ReactNode } from 'react';

/**
 * Optional deterministic presentation overrides for frame-based demos.
 * Normal application settings remain locally interactive when no value is provided.
 */
export interface SettingsFramePresentationState {
  accountMenuOpen?: boolean;
  activeSectionId?: string;
  byokAddFormOpen?: boolean;
  byokProviderPickerOpen?: boolean;
  modelPickerOpen?: boolean;
}

const SettingsFramePresentationContext =
  createContext<SettingsFramePresentationState | null>(null);

export const SettingsFramePresentationProvider = ({
  value,
  children,
}: {
  value: SettingsFramePresentationState | null;
  children: ReactNode;
}) => (
  <SettingsFramePresentationContext.Provider value={value}>
    {children}
  </SettingsFramePresentationContext.Provider>
);

export const useSettingsFramePresentation = () =>
  useContext(SettingsFramePresentationContext);
