// Zustand UI cache for shortcut config. Source of truth is main process (electron-store).
import { create } from 'zustand';
import type { ShortcutAction, ShortcutConfig } from 'shared/shortcut/types';

interface ShortcutCacheState {
  config: ShortcutConfig | null;
  actions: ShortcutAction[];
  isLoading: boolean;
  setConfig: (config: ShortcutConfig) => void;
  setActions: (actions: ShortcutAction[]) => void;
  setIsLoading: (loading: boolean) => void;
}

export const useShortcutCacheStore = create<ShortcutCacheState>((set) => ({
  config: null,
  actions: [],
  isLoading: true,
  setConfig: (config) => set({ config, isLoading: false }),
  setActions: (actions) => set({ actions }),
  setIsLoading: (isLoading) => set({ isLoading }),
}));
