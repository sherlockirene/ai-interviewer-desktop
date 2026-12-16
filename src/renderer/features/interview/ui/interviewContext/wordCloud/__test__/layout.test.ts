import { describe, expect, it } from 'vitest';
import { buildWordCloudEdges, buildWordCloudLayout } from '../layout';
import type { CloudToken, WordCloudControls } from '../types';

const createTokens = (): CloudToken[] => {
  return [
    { text: '张八条', weight: 4, source: 'basic', confidence: 0.99, fieldKey: 'name' },
    { text: '前端工程师', weight: 3, source: 'basic', confidence: 0.9, fieldKey: 'currentPosition' },
    { text: '本科', weight: 2, source: 'education', confidence: 0.88, fieldKey: 'highestDegree' },
    { text: '武汉大学', weight: 2, source: 'education', confidence: 0.82, fieldKey: 'school' },
    { text: 'TypeScript', weight: 3, source: 'skill', confidence: 0.93, fieldKey: 'coreSkills' },
    { text: 'React', weight: 3, source: 'skill', confidence: 0.93, fieldKey: 'coreSkills' },
    { text: 'Node.js', weight: 2, source: 'skill', confidence: 0.9, fieldKey: 'coreSkills' },
    { text: '工业软件开发', weight: 2, source: 'work', confidence: 0.86, fieldKey: 'workExperience' },
    { text: '性能优化', weight: 1, source: 'work', confidence: 0.8, fieldKey: 'achievements' },
    { text: 'CAD模块重构', weight: 2, source: 'project', confidence: 0.84, fieldKey: 'projectExperience' },
    { text: '跨团队协同', weight: 1, source: 'project', confidence: 0.75, fieldKey: 'strengths' },
  ];
};

const defaultControls: WordCloudControls = {
  spread: 54,
  lineDensity: 48,
  colorIntensity: 64,
  fontScale: 58,
  seed: 20260327,
};

describe('word cloud layout and edges', () => {
  it('reserves enough horizontal space for long Chinese keywords', () => {
    const tokens = createTokens().slice(0, 1);
    tokens.push({ text: '推进稳定性与容量治理', weight: 2, source: 'project', confidence: 0.9, fieldKey: 'projectExperience' });
    const word = buildWordCloudLayout(tokens, defaultControls)[1];
    expect(word.w).toBeGreaterThan(30);
  });
  it('gives sparse keyword clouds an airy elliptical perimeter', () => {
    const layout = buildWordCloudLayout(createTokens().slice(0, 2), defaultControls);
    const word = layout[1];
    // 稀疏数据也应铺开围绕中心，而不是紧贴标题形成拥挤的一行。
    const ellipticalRadius = Math.hypot(word.x - 50, (word.y - 50) / 0.82);
    expect(ellipticalRadius).toBeGreaterThan(26);
  });
  it('keeps center protected zone for non-center words', () => {
    const layout = buildWordCloudLayout(createTokens(), defaultControls);
    const centerId = layout.find(item => item.isCenter)?.id;

    expect(centerId).toBeTruthy();

    for (const node of layout) {
      if (node.isCenter) {
        continue;
      }
      const inCenterX = Math.abs(node.x - 50) < 16;
      const inCenterY = Math.abs(node.y - 50) < 12;
      expect(inCenterX && inCenterY).toBe(false);
    }
  });

  it('avoids overlaps for placed nodes', () => {
    const layout = buildWordCloudLayout(createTokens(), defaultControls);

    for (let i = 0; i < layout.length; i += 1) {
      for (let j = i + 1; j < layout.length; j += 1) {
        const a = layout[i];
        const b = layout[j];
        const overlapX = Math.abs(a.x - b.x) < (a.w + b.w) / 2;
        const overlapY = Math.abs(a.y - b.y) < (a.h + b.h) / 2;
        expect(overlapX && overlapY).toBe(false);
      }
    }
  });

  it('prefers same-source links and respects bridge cap', () => {
    const layout = buildWordCloudLayout(createTokens(), defaultControls);
    const edges = buildWordCloudEdges(layout, defaultControls);
    const crossSourceEdges = edges.filter(
      edge =>
        layout[edge.from]?.token.source !== layout[edge.to]?.token.source
    );
    const sameSourceEdges = edges.filter(
      edge =>
        layout[edge.from]?.token.source === layout[edge.to]?.token.source
    );

    expect(sameSourceEdges.length).toBeGreaterThanOrEqual(crossSourceEdges.length);
    expect(crossSourceEdges.length).toBeLessThanOrEqual(6);
  });

  it('avoids rendering edges through center protected region', () => {
    const layout = buildWordCloudLayout(createTokens(), defaultControls);
    const edges = buildWordCloudEdges(layout, defaultControls);
    const centerRadiusX = 19;
    const centerRadiusY = 14;

    const inCenter = (x: number, y: number) => {
      const nx = (x - 50) / centerRadiusX;
      const ny = (y - 50) / centerRadiusY;
      return nx * nx + ny * ny <= 1;
    };

    const sampleLineHasCenterHit = (
      ax: number,
      ay: number,
      bx: number,
      by: number
    ) => {
      for (let t = 0; t <= 1; t += 0.08) {
        const x = ax + (bx - ax) * t;
        const y = ay + (by - ay) * t;
        if (inCenter(x, y)) {
          return true;
        }
      }
      return false;
    };

    for (const edge of edges) {
      const from = layout[edge.from];
      const to = layout[edge.to];
      const hasCenterHit = sampleLineHasCenterHit(from.x, from.y, to.x, to.y);
      expect(hasCenterHit).toBe(false);
    }
  });

  it('increases edge count monotonically with line density', () => {
    const layout = buildWordCloudLayout(createTokens(), defaultControls);
    const low = buildWordCloudEdges(layout, { ...defaultControls, lineDensity: 10 });
    const high = buildWordCloudEdges(layout, { ...defaultControls, lineDensity: 95 });

    expect(high.length).toBeGreaterThanOrEqual(low.length);
  });

  it('is deterministic with the same seed', () => {
    const tokens = createTokens();
    const a = buildWordCloudLayout(tokens, { ...defaultControls, seed: 42 });
    const b = buildWordCloudLayout(tokens, { ...defaultControls, seed: 42 });

    expect(a).toStrictEqual(b);

    const edgesA = buildWordCloudEdges(a, { ...defaultControls, seed: 42 });
    const edgesB = buildWordCloudEdges(b, { ...defaultControls, seed: 42 });
    expect(edgesA).toStrictEqual(edgesB);
  });
});
