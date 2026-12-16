// Unit tests for the UI-only user store.
import { beforeEach, describe, expect, it } from 'vitest';

import { useUserStore } from '../useUserStore';

describe('useUserStore', () => {
  beforeEach(() => {
    useUserStore.setState({
      userName: 'User',
      avatarUrl: '',
    });
  });

  it('initializes with default user profile values', () => {
    expect(useUserStore.getState()).toEqual({
      userName: 'User',
      avatarUrl: '',
      setUserName: useUserStore.getState().setUserName,
      setAvatarUrl: useUserStore.getState().setAvatarUrl,
      clearUserName: useUserStore.getState().clearUserName,
    });
  });

  it('updates the user name', () => {
    useUserStore.getState().setUserName('Alex');
    expect(useUserStore.getState().userName).toBe('Alex');
  });

  it('updates the avatar URL', () => {
    useUserStore.getState().setAvatarUrl('https://example.com/avatar.png');
    expect(useUserStore.getState().avatarUrl).toBe(
      'https://example.com/avatar.png'
    );
  });

  it('clears the user name', () => {
    useUserStore.getState().setUserName('Alex');
    useUserStore.getState().clearUserName();
    expect(useUserStore.getState().userName).toBe('User');
  });
});
