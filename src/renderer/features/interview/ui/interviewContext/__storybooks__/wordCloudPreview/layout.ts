import type { CloudEdge, CloudToken, PlacedCloudToken } from './types';

const estimateTokenBox = (token: CloudToken): { w: number; h: number } => {
  const length = Array.from(token.text).length;
  const base =
    token.weight === 'lg'
      ? { w: 12.8, h: 8.2 }
      : token.weight === 'md'
        ? { w: 9.6, h: 6.5 }
        : { w: 7.9, h: 5.7 };

  return {
    w: Math.min(31, base.w + length * 1.2),
    h: base.h,
  };
};

const isOverlapping = (
  candidate: { x: number; y: number; w: number; h: number },
  placed: PlacedCloudToken[]
) => {
  for (const item of placed) {
    if (
      Math.abs(candidate.x - item.x) < (candidate.w + item.w) / 2 + 0.9 &&
      Math.abs(candidate.y - item.y) < (candidate.h + item.h) / 2 + 0.9
    ) {
      return true;
    }
  }
  return false;
};

const inCenterProtectedZone = (candidate: {
  x: number;
  y: number;
  w: number;
  h: number;
}) => {
  const centerRx = 18.5;
  const centerRy = 13.5;
  return (
    Math.abs(candidate.x - 50) < centerRx + candidate.w / 2 &&
    Math.abs(candidate.y - 50) < centerRy + candidate.h / 2
  );
};

export const buildLayout = (
  tokens: CloudToken[],
  spreadFactor: number
): PlacedCloudToken[] => {
  const placed: PlacedCloudToken[] = [];
  const weighted = [...tokens].sort((a, b) => {
    const score = { lg: 3, md: 2, sm: 1 };
    return score[b.weight] - score[a.weight];
  });

  for (const [index, token] of weighted.entries()) {
    const box = estimateTokenBox(token);
    const baseRadius =
      (token.weight === 'lg' ? 22 : token.weight === 'md' ? 28 : 34) *
      spreadFactor;
    const scales = [1, 0.92, 0.84];
    let done = false;

    for (const scale of scales) {
      const sw = box.w * scale;
      const sh = box.h * scale;

      for (let step = 0; step < 760; step += 1) {
        const angle = (((index + 1) * 47 + step * 8) * Math.PI) / 180;
        const radius =
          baseRadius + Math.floor(step / 62) * (1.05 * spreadFactor);
        const x = 50 + Math.cos(angle) * radius;
        const y = 50 + Math.sin(angle) * radius * 0.74;
        const candidate = { x, y, w: sw, h: sh };
        const outOfBounds =
          x - sw / 2 < 10 ||
          x + sw / 2 > 90 ||
          y - sh / 2 < 11 ||
          y + sh / 2 > 89;

        if (outOfBounds || inCenterProtectedZone(candidate)) {
          continue;
        }
        if (isOverlapping(candidate, placed)) {
          continue;
        }
        placed.push({ token, ...candidate, scale });
        done = true;
        break;
      }
      if (done) {
        break;
      }
    }

    if (done) {
      continue;
    }

    // 扫描兜底，尽量不丢词
    for (let gy = 16; gy <= 84; gy += 2) {
      let matched = false;
      for (let gx = 14; gx <= 86; gx += 2) {
        const candidate = { x: gx, y: gy, w: box.w * 0.78, h: box.h * 0.78 };
        if (inCenterProtectedZone(candidate)) {
          continue;
        }
        if (isOverlapping(candidate, placed)) {
          continue;
        }
        placed.push({ token, ...candidate, scale: 0.78 });
        done = true;
        matched = true;
        break;
      }
      if (matched) {
        break;
      }
    }

    if (!done) {
      const fallbackY = 14 + ((index * 7) % 72);
      const fallbackX = 16 + ((index * 11) % 68);
      placed.push({
        token,
        x: fallbackX,
        y: fallbackY,
        w: box.w * 0.72,
        h: box.h * 0.72,
        scale: 0.72,
      });
    }
  }

  return placed;
};

export const buildEdges = (
  placed: PlacedCloudToken[],
  lineDensity: number
): CloudEdge[] => {
  if (placed.length < 2) {
    return [];
  }

  const degree = new Array(placed.length).fill(0);
  const edges: CloudEdge[] = [];
  const edgeSet = new Set<string>();
  const sameSourceThreshold = 260 + lineDensity * 7.8;
  const bridgeThreshold = 360 + lineDensity * 7.2;
  const maxBridges = Math.max(4, Math.floor(lineDensity / 10));
  const maxDegree = 3 + Math.floor(lineDensity / 20);
  const sameSourceLinksPerNode = 1 + Math.floor(lineDensity / 16);

  const addEdge = (a: number, b: number) => {
    const from = Math.min(a, b);
    const to = Math.max(a, b);
    const key = `${from}-${to}`;
    if (edgeSet.has(key)) {
      return;
    }
    edgeSet.add(key);
    edges.push({ from, to });
    degree[from] += 1;
    degree[to] += 1;
  };

  // 同来源优先连线
  for (let i = 0; i < placed.length; i += 1) {
    if (degree[i] >= maxDegree) {
      continue;
    }
    const candidates: Array<{ idx: number; d2: number }> = [];

    for (let j = 0; j < placed.length; j += 1) {
      if (i === j) {
        continue;
      }
      if (placed[i].token.source !== placed[j].token.source) {
        continue;
      }
      if (degree[j] >= maxDegree) {
        continue;
      }
      const dx = placed[i].x - placed[j].x;
      const dy = placed[i].y - placed[j].y;
      const d2 = dx * dx + dy * dy;
      if (d2 > sameSourceThreshold) {
        continue;
      }
      candidates.push({ idx: j, d2 });
    }

    candidates.sort((a, b) => a.d2 - b.d2);
    let linked = 0;
    for (const candidate of candidates) {
      if (linked >= sameSourceLinksPerNode || degree[i] >= maxDegree) {
        break;
      }
      if (degree[candidate.idx] >= maxDegree) {
        continue;
      }
      addEdge(i, candidate.idx);
      linked += 1;
    }
  }

  // 少量跨来源桥接
  const sources: Array<CloudToken['source']> = [
    'basic',
    'education',
    'work',
    'project',
    'skill',
  ];

  let bridgeCount = 0;
  for (let a = 0; a < sources.length; a += 1) {
    for (let b = a + 1; b < sources.length; b += 1) {
      if (bridgeCount >= maxBridges) {
        break;
      }
      let bestA = -1;
      let bestB = -1;
      let bestDist = Number.POSITIVE_INFINITY;

      for (let i = 0; i < placed.length; i += 1) {
        if (placed[i].token.source !== sources[a] || degree[i] >= maxDegree + 1) {
          continue;
        }
        for (let j = 0; j < placed.length; j += 1) {
          if (placed[j].token.source !== sources[b] || degree[j] >= maxDegree + 1) {
            continue;
          }
          const dx = placed[i].x - placed[j].x;
          const dy = placed[i].y - placed[j].y;
          const d2 = dx * dx + dy * dy;
          if (d2 < bestDist) {
            bestDist = d2;
            bestA = i;
            bestB = j;
          }
        }
      }

      if (bestA >= 0 && bestB >= 0 && bestDist < bridgeThreshold) {
        addEdge(bestA, bestB);
        bridgeCount += 1;
      }
    }
  }

  return edges;
};
