// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import i18n from 'i18n';
import { ReplayConfirmationDialog } from '../ReplayConfirmationDialog';

afterEach(cleanup);

beforeEach(async () => {
  await i18n.changeLanguage('zh-CN');
});

describe('ReplayConfirmationDialog', () => {
  it('renders session coverage confirmation as a global modal and routes actions', () => {
    const onClose = vi.fn();
    const onCompleteMissing = vi.fn();
    const onGenerateDirectly = vi.fn();

    render(
      <ReplayConfirmationDialog
        dialog={{
          kind: 'session_review_coverage',
          mode: 'interviewee',
          totalCount: 2,
          readyCount: 1,
          missingCount: 1,
          missingCardIds: ['card-2'],
          missingTextCardIds: ['card-2'],
          missingQuestionTextCount: 0,
          missingCandidateAnswerTextCount: 1,
          audioBackedTextFieldCount: 1,
          unavailableTextFieldCount: 0,
          canGenerateDirectly: true,
        }}
        onClose={onClose}
        onCompleteMissing={onCompleteMissing}
        onGenerateDirectly={onGenerateDirectly}
        onConfirmDelete={vi.fn()}
      />
    );

    expect(screen.getByTestId('replay-confirmation-dialog')).toBeTruthy();
    fireEvent.click(screen.getByTestId('replay-coverage-complete-missing'));
    fireEvent.click(screen.getByTestId('replay-coverage-generate-directly'));

    expect(onCompleteMissing).toHaveBeenCalledWith(['card-2']);
    expect(onGenerateDirectly).toHaveBeenCalledTimes(1);
  });

  it('renders card deletion confirmation as a global modal', () => {
    const onConfirmDelete = vi.fn();
    render(
      <ReplayConfirmationDialog
        dialog={{
          kind: 'delete_card',
          cardId: 'card-1',
          questionText: '解释缓存策略',
        }}
        onClose={vi.fn()}
        onCompleteMissing={vi.fn()}
        onGenerateDirectly={vi.fn()}
        onConfirmDelete={onConfirmDelete}
      />
    );

    fireEvent.click(screen.getByTestId('replay-delete-confirm'));
    expect(onConfirmDelete).toHaveBeenCalledWith('card-1');
  });

  it('matches the native utility shell and destructive action hierarchy', () => {
    render(
      <ReplayConfirmationDialog
        dialog={{
          kind: 'delete_card',
          cardId: 'card-1',
          questionText: '解释缓存策略',
        }}
        onClose={vi.fn()}
        onCompleteMissing={vi.fn()}
        onGenerateDirectly={vi.fn()}
        onConfirmDelete={vi.fn()}
      />
    );

    const overlay = screen.getByTestId('replay-confirmation-dialog');
    expect(overlay.className).toContain('bg-[var(--ui-overlay)]');

    const dialog = screen.getByRole('dialog');
    expect(dialog.className).toContain('max-w-[480px]');
    expect(dialog.className).toContain('border-[var(--ui-border)]');
    expect(dialog.className).toContain('bg-[var(--ui-surface-popover)]');
    expect(dialog.className).toContain('shadow-[var(--ui-panel-shadow)]');
    expect(dialog.className).not.toContain('backdrop-blur');
    expect(screen.getByRole('heading').textContent).toBe(
      '永久删除这张卡片？'
    );

    const deleteButton = screen.getByTestId('replay-delete-confirm');
    expect(deleteButton.className).toContain('text-[var(--ui-status-error)]');
    expect(deleteButton.parentElement?.className).toContain('mt-5');
  });

  it('matches the native utility coverage metrics and primary action', () => {
    render(
      <ReplayConfirmationDialog
        dialog={{
          kind: 'session_review_coverage',
          mode: 'interviewee',
          totalCount: 12,
          readyCount: 8,
          missingCount: 4,
          missingCardIds: ['card-9', 'card-10', 'card-11', 'card-12'],
          missingTextCardIds: ['card-9', 'card-10', 'card-11'],
          missingQuestionTextCount: 1,
          missingCandidateAnswerTextCount: 2,
          audioBackedTextFieldCount: 2,
          unavailableTextFieldCount: 1,
          canGenerateDirectly: true,
        }}
        onClose={vi.fn()}
        onCompleteMissing={vi.fn()}
        onGenerateDirectly={vi.fn()}
        onConfirmDelete={vi.fn()}
      />
    );

    expect(screen.getByRole('heading').textContent).toBe('生成整轮复盘');
    expect(screen.getByText('总计').nextElementSibling?.textContent).toBe(
      '12'
    );
    expect(screen.getByText('已完成').nextElementSibling?.textContent).toBe(
      '8'
    );
    expect(screen.getByText('待补齐').nextElementSibling?.textContent).toBe(
      '4'
    );
    expect(screen.getByText('缺问题').nextElementSibling?.textContent).toBe(
      '1'
    );
    expect(screen.getByText('缺回答').nextElementSibling?.textContent).toBe(
      '2'
    );
    expect(screen.getByText('有音频').nextElementSibling?.textContent).toBe(
      '2'
    );
    expect(screen.getByText('无音频').nextElementSibling?.textContent).toBe(
      '1'
    );

    const directButton = screen.getByTestId(
      'replay-coverage-generate-directly'
    );
    expect(directButton.className).toContain('border-[var(--ui-border)]');
    expect(directButton.className).toContain('text-[var(--ui-text-primary)]');

    const primaryButton = screen.getByTestId(
      'replay-coverage-complete-missing'
    );
    expect(primaryButton.className).toContain('bg-[var(--ui-action)]');
    expect(primaryButton.className).toContain('text-[var(--ui-action-foreground)]');
    expect(primaryButton.parentElement?.className).toContain('mt-5');
  });

  it('prevents repeated destructive confirmation while the host closes the modal', () => {
    const onConfirmDelete = vi.fn();
    render(
      <ReplayConfirmationDialog
        dialog={{
          kind: 'delete_card',
          cardId: 'card-1',
          questionText: '解释缓存策略',
        }}
        onClose={vi.fn()}
        onCompleteMissing={vi.fn()}
        onGenerateDirectly={vi.fn()}
        onConfirmDelete={onConfirmDelete}
      />
    );

    expect(
      screen.getByText(
        '将同时删除历次回答、音频、AI 复盘和记忆状态，删除后无法恢复。'
      )
    ).toBeTruthy();

    const confirmButton = screen.getByTestId('replay-delete-confirm');
    fireEvent.click(confirmButton);
    fireEvent.click(confirmButton);

    expect(onConfirmDelete).toHaveBeenCalledTimes(1);
  });
});
