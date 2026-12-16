// 正式视频 Story 注册表合同：只接受可定位、可复现、显式版本化的基线。
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { LIVE_INTERVIEW_GUIDANCE_STAGES } from '../interview/live-interview-guidance-v1/liveInterviewGuidanceStages';
import { PREP_STORY_STATES } from '../interview/prep-v1/prepStates';

const loadVideoStories = async () => {
  const moduleUrl = pathToFileURL(
    resolve(process.cwd(), 'src/renderer/videoStories/index.ts')
  ).href;
  return import(/* @vite-ignore */ moduleUrl).catch(() => null);
};

const JOURNEY_STATES = [
  'home',
  'session',
  'resume',
  'job',
  'details',
  'devices',
  'listening',
  'confirmed',
  'streaming',
  'completed',
  'answered',
  'cardReview',
  'sessionReview',
] as const;

type ManifestSummary = { id: string; version: number };

describe('video story manifest registry', () => {
  it('registers unique versioned production baselines', async () => {
    const videoStories = await loadVideoStories();
    expect(videoStories).not.toBeNull();
    const manifests = (videoStories?.VIDEO_STORY_MANIFESTS ??
      []) as readonly ManifestSummary[];
    expect(manifests.map(item => item.id)).toEqual([
      'interview.journey.v1',
      'review-plan.workspace.v1',
      'interview.prep.v1',
      'interview.live-interview-guidance.v1',
      'review-training-exam.v1',
      'interview.byok.v1',
    ]);
    expect(new Set(manifests.map(item => item.id)).size).toBe(manifests.length);
    expect(manifests.every(item => item.version === 1)).toBe(true);
  }, 20_000);

  it('registers the review plan workspace baseline in both registries', async () => {
    const videoStories = await loadVideoStories();
    expect(videoStories).not.toBeNull();
    const manifest = videoStories?.getVideoStoryManifest(
      'review-plan.workspace.v1'
    );
    expect(manifest?.stateIds).toEqual([
      'directions',
      'destination',
      'generating',
      'overview-initial',
      'practice-answering',
      'practice-revealed',
      'practice-history',
      'practice-current',
      'practice-progress',
      'practice-final',
      'practice-rated',
      'overview-updated',
    ]);
    expect(manifest?.formats).toEqual(['landscape', 'vertical']);

    const runtimeModule = await import('../runtimeRegistry');
    const baselineModule = await import(
      '../review-plan/workspace-v1/ReviewPlanWorkspaceBaseline'
    );
    const runtime = (
      runtimeModule.VIDEO_STORY_RUNTIME as Record<
        string,
        { component: unknown } | undefined
      >
    )['review-plan.workspace.v1'];
    expect(runtime?.component).toBe(
      baselineModule.ReviewPlanWorkspaceBaseline
    );
  });

  it('registers the E03 prep baseline manifest', async () => {
    const videoStories = await loadVideoStories();
    expect(videoStories).not.toBeNull();
    const manifest = videoStories?.getVideoStoryManifest(
      'interview.prep.v1'
    );
    expect(manifest?.stateIds).toEqual(PREP_STORY_STATES);
    expect(manifest?.formats).toEqual(['landscape', 'vertical']);

    const runtimeModule = await import('../runtimeRegistry');
    const baselineModule = await import(
      '../interview/prep-v1/PrepStoryBaseline'
    );
    const runtime = (
      runtimeModule.VIDEO_STORY_RUNTIME as Record<
        string,
        { component: unknown } | undefined
      >
    )['interview.prep.v1'];
    expect(runtime?.component).toBe(baselineModule.PrepStoryBaseline);
  });

  it('exposes the approved journey states and landscape + vertical capability', async () => {
    const videoStories = await loadVideoStories();
    expect(videoStories).not.toBeNull();
    const manifest = videoStories?.getVideoStoryManifest(
      'interview.journey.v1'
    );
    expect(manifest?.stateIds).toEqual(JOURNEY_STATES);
    expect(manifest?.formats).toEqual(['landscape', 'vertical']);
    expect(manifest?.canvas).toEqual({ width: 1680, height: 980 });
  });

  it('exposes E04-specific stages and its own baseline runtime', async () => {
    const videoStories = await loadVideoStories();
    expect(videoStories).not.toBeNull();
    const manifest = videoStories?.getVideoStoryManifest(
      'interview.live-interview-guidance.v1'
    );
    expect(manifest?.stateIds).toEqual(LIVE_INTERVIEW_GUIDANCE_STAGES);
    expect(manifest?.formats).toEqual(['landscape', 'vertical']);

    const runtimeModule = await import('../runtimeRegistry');
    const baselineModule = await import(
      '../interview/live-interview-guidance-v1/LiveInterviewGuidanceBaseline'
    );
    const runtime = (
      runtimeModule.VIDEO_STORY_RUNTIME as Record<
        string,
        { component: unknown } | undefined
      >
    )['interview.live-interview-guidance.v1'];
    expect(runtime?.component).toBe(
      baselineModule.LiveInterviewGuidanceBaseline
    );
  });

  it('builds deterministic journey state fixtures', async () => {
    const videoStories = await loadVideoStories();
    expect(videoStories).not.toBeNull();
    for (const stateId of JOURNEY_STATES) {
      const first = videoStories?.buildJourneyVideoState(stateId);
      const second = videoStories?.buildJourneyVideoState(stateId);
      expect(first).toEqual(second);
      expect(first?.phase).toBe(stateId);
    }
  });

  it('provides dedicated baseline stories and isolated Storybook commands', async () => {
    const root = process.cwd();
    const [journeyStory, e04Story, baseConfig, videoConfig, packageJson] =
      await Promise.all([
        readFile(
          resolve(
            root,
            'src/renderer/videoStories/interview/journey-v1/JourneyBaseline.stories.tsx'
          ),
          'utf8'
        ),
        readFile(
          resolve(
            root,
            'src/renderer/videoStories/interview/live-interview-guidance-v1/LiveInterviewGuidance.stories.tsx'
          ),
          'utf8'
        ),
        readFile(resolve(root, '.storybook/main.ts'), 'utf8'),
        readFile(resolve(root, '.storybook-video/main.ts'), 'utf8'),
        readFile(resolve(root, 'package.json'), 'utf8'),
      ]);

    expect(journeyStory).toContain("title: 'Video Baselines/Interview/Journey v1'");
    expect(e04Story).toContain(
      "title: 'Video Baselines/E04 · Live Interview Guidance v1'"
    );
    expect(e04Story).not.toContain('Journey v1');
    expect(baseConfig).toContain("../src/renderer/videoStories/**/*.stories");
    expect(videoConfig).toContain("../src/renderer/videoStories/**/*.stories");

    const scripts = JSON.parse(packageJson).scripts as Record<string, string>;
    expect(scripts['storybook:video']).toContain('-c .storybook-video');
    expect(scripts['test:video-stories']).toContain('--maxWorkers=1');
    expect(scripts['test:video-stories']).toContain('--no-file-parallelism');
  });

  it('keeps the manifest registry independent from React runtime state', async () => {
    const manifestSource = await readFile(
      resolve(
        process.cwd(),
        'src/renderer/videoStories/interview/journey-v1/manifest.ts'
      ),
      'utf8'
    );
    expect(manifestSource).not.toContain("from './state'");
    expect(manifestSource).not.toContain('usePrototypeJourney');
  });
});
