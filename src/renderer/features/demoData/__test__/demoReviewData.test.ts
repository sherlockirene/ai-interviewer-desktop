import { describe, expect, it } from 'vitest';

import { isInterviewerAssessmentCurrent } from 'renderer/application/domain/replay/interviewerReview/interviewerAssessmentValidity';
import { buildCardReviewInput } from 'renderer/application/domain/replay/review/reviewInput';

import { DEMO_DATA_VERSION } from '../constants';
import * as sessionExports from '../sessions';

const { DEMO_SESSIONS } = sessionExports;

describe('默认复盘评分示例数据', () => {
  it('通过新版本提供三组可识别的深度示例', () => {
    expect(DEMO_DATA_VERSION).toBe(8);

    const deepSessions = DEMO_SESSIONS.filter(demo =>
      demo.session.tags?.includes('完整示例')
    );
    expect(deepSessions.map(demo => demo.session.id)).toEqual([
      'demo-bytedance-fe-001',
      'demo-xiaohongshu-pm-001',
      'demo-platform-b-backend-001',
    ]);
    expect(
      deepSessions.every(demo => demo.session.tags?.includes('双模式'))
    ).toBe(true);
  });

  it('物化三组示例为生产可读取的 Ready 数据', async () => {
    const buildDemoSessions = Reflect.get(
      sessionExports,
      'buildDemoSessions'
    ) as undefined | ((now: number) => Promise<typeof DEMO_SESSIONS>);
    expect(typeof buildDemoSessions).toBe('function');

    const sessions = await buildDemoSessions?.(1_800_000_000_000);
    expect(sessions).toHaveLength(3);
    for (const demo of sessions ?? []) {
      expect(
        demo.cards.every(card => {
          const review = card.metadata?.review as
            | { status?: string }
            | undefined;
          const assessment = card.metadata?.interviewerAssessment as
            | { status?: string }
            | undefined;
          return review?.status === 'ready' && assessment?.status === 'ready';
        })
      ).toBe(true);

      const sessionReview = demo.session.metadata?.review as
        | { status?: string }
        | undefined;
      const interviewerReview = demo.session.metadata?.interviewerReview as
        | { status?: string }
        | undefined;
      expect(sessionReview?.status).toBe('ready');
      expect(interviewerReview?.status).toBe('ready');
    }
  });

  it('为深度示例记录稳定来源和模式范围', async () => {
    const sessions = await sessionExports.buildDemoSessions(1_800_000_000_000);
    const deepSessions = sessions.filter(demo =>
      demo.session.tags?.includes('完整示例')
    );

    expect(deepSessions.map(demo => demo.session.metadata?.demoData)).toEqual([
      { version: 8, origin: 'builtin', modes: ['candidate', 'interviewer'] },
      { version: 8, origin: 'builtin', modes: ['candidate', 'interviewer'] },
      { version: 8, origin: 'builtin', modes: ['candidate', 'interviewer'] },
    ]);
  });

  it('单卡输入指纹与当前示例内容一致且整轮聚合覆盖全部卡片', async () => {
    const sessions = await sessionExports.buildDemoSessions(1_800_000_000_000);
    for (const demo of sessions.filter(item => item.session.tags?.includes('完整示例'))) {
      const modes = (demo.session.metadata?.demoData as { modes: string[] }).modes;
      for (const card of demo.cards) {
        const persistedCard = {
          ...card,
          interviewId: demo.session.id,
          createdAt: demo.session.startedAt + card.createdAtOffsetMs,
        };
        if (modes.includes('candidate')) {
          const input = await buildCardReviewInput(persistedCard);
          expect((card.metadata?.review as { inputHash: string }).inputHash).toBe(
            input.inputHash
          );
        }
        if (modes.includes('interviewer')) {
          expect(
            await isInterviewerAssessmentCurrent(
              persistedCard,
              demo.session
            )
          ).toBe(true);
        }
      }
      if (modes.includes('candidate')) {
        const review = demo.session.metadata?.review as {
          result: { report: { aggregate: { validCardCount: number } } };
        };
        expect(review.result.report.aggregate.validCardCount).toBe(
          demo.cards.length
        );
      }
      if (modes.includes('interviewer')) {
        const review = demo.session.metadata?.interviewerReview as {
          result: { report: { aggregate: { validCardCount: number } } };
        };
        expect(review.result.report.aggregate.validCardCount).toBe(
          demo.cards.length
        );
      }
    }
  });

  it('五个维度提供各自的诊断内容而不是重复同一段模板', async () => {
    const sessions = await sessionExports.buildDemoSessions(1_800_000_000_000);
    const platformB = sessions.find(
      demo => demo.session.id === 'demo-platform-b-backend-001'
    );
    const firstCard = platformB?.cards[0];
    const candidateDimensions = (
      firstCard?.metadata?.review as {
        dimensions: Record<string, { detail: { gap: string } }>;
      }
    ).dimensions;
    const interviewerDimensions = (
      firstCard?.metadata?.interviewerAssessment as {
        result: {
          dimensions: Record<string, { detail: { concern: string } }>;
        };
      }
    ).result.dimensions;

    expect(
      new Set(Object.values(candidateDimensions).map(item => item.detail.gap))
        .size
    ).toBe(5);
    expect(
      new Set(
        Object.values(interviewerDimensions).map(item => item.detail.concern)
      ).size
    ).toBe(5);
  });
});
