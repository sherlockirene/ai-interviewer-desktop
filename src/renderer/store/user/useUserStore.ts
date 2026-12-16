import { create } from 'zustand';

interface UserState {
  userName: string;
  avatarUrl: string;

  setUserName: (name: string) => void;
  setAvatarUrl: (url: string) => void;
  clearUserName: () => void;
}

export const useUserStore = create<UserState>(set => ({
  userName: 'User',
  avatarUrl: '',
  setUserName: name => set({ userName: name }),
  setAvatarUrl: url => set({ avatarUrl: url }),
  clearUserName: () => set({ userName: 'User' }),
}));
