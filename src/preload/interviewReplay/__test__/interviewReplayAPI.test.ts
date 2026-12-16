// Unit tests for the preload interview replay IPC bridge.
import { describe, expect, it, vi } from 'vitest';

import { INTERVIEW_REPLAY_IPC_CHANNELS } from 'shared/interview-replay/ipc';
import { createInterviewReplayAPI } from '../interviewReplayAPI';

let invokeMock: ReturnType<typeof vi.fn>;

vi.mock('electron', () => ({
  ipcRenderer: {
    invoke: (...args: unknown[]) => invokeMock(...args),
  },
}));

describe('createInterviewReplayAPI', () => {
  it('按会话和卡片转发短期记忆读取', async () => {
    invokeMock = vi.fn().mockResolvedValue([]);
    await createInterviewReplayAPI().listContextCardsBefore(
      'session-1',
      'card-2',
      3
    );
    expect(invokeMock).toHaveBeenCalledWith(
      'interview-replay:list-context-cards-before',
      'session-1',
      'card-2',
      3
    );
  });
  it('forwards replay calls over IPC', async () => {
    invokeMock = vi.fn().mockResolvedValue(undefined);
    const api = createInterviewReplayAPI();

    await api.listSessions();
    await api.getSession('session-1');
    await api.upsertSession({
      id: 'session-1',
      title: 'Interview',
      startedAt: 10,
    });
    await api.updateSession('session-1', { title: 'Updated' });
    await api.deleteSession('session-1');
    await api.listCards('session-1');
    await api.listCardsLite('session-1');
    await api.getCardDetail('session-1', 'card-1', 'req-1');
    await api.cancelCardDetail('req-1');
    await api.upsertCard({
      cardId: 'card-1',
      interviewId: 'session-1',
      questionText: 'Question',
      createdAt: 20,
    });
    await api.updateCard('session-1', 'card-1', { answerText: 'Answer' });
    await api.deleteCard('session-1', 'card-1');

    expect(invokeMock).toHaveBeenCalledWith(
      INTERVIEW_REPLAY_IPC_CHANNELS.listSessions,
      undefined
    );
    expect(invokeMock).toHaveBeenCalledWith(
      INTERVIEW_REPLAY_IPC_CHANNELS.getSession,
      'session-1'
    );
    expect(invokeMock).toHaveBeenCalledWith(
      INTERVIEW_REPLAY_IPC_CHANNELS.upsertSession,
      {
        id: 'session-1',
        title: 'Interview',
        startedAt: 10,
      }
    );
    expect(invokeMock).toHaveBeenCalledWith(
      INTERVIEW_REPLAY_IPC_CHANNELS.updateSession,
      'session-1',
      { title: 'Updated' }
    );
    expect(invokeMock).toHaveBeenCalledWith(
      INTERVIEW_REPLAY_IPC_CHANNELS.deleteSession,
      'session-1'
    );
    expect(invokeMock).toHaveBeenCalledWith(
      INTERVIEW_REPLAY_IPC_CHANNELS.listCards,
      'session-1',
      undefined
    );
    expect(invokeMock).toHaveBeenCalledWith(
      INTERVIEW_REPLAY_IPC_CHANNELS.listCardsLite,
      'session-1',
      undefined
    );
    expect(invokeMock).toHaveBeenCalledWith(
      INTERVIEW_REPLAY_IPC_CHANNELS.getCardDetail,
      'session-1',
      'card-1',
      'req-1'
    );
    expect(invokeMock).toHaveBeenCalledWith(
      INTERVIEW_REPLAY_IPC_CHANNELS.cancelCardDetail,
      'req-1'
    );
    expect(invokeMock).toHaveBeenCalledWith(
      INTERVIEW_REPLAY_IPC_CHANNELS.upsertCard,
      {
        cardId: 'card-1',
        interviewId: 'session-1',
        questionText: 'Question',
        createdAt: 20,
      }
    );
    expect(invokeMock).toHaveBeenCalledWith(
      INTERVIEW_REPLAY_IPC_CHANNELS.updateCard,
      'session-1',
      'card-1',
      { answerText: 'Answer' }
    );
    expect(invokeMock).toHaveBeenCalledWith(
      INTERVIEW_REPLAY_IPC_CHANNELS.deleteCard,
      'session-1',
      'card-1'
    );
  });
});
