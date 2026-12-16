import type {
  CloudEdge,
  CloudLayoutNode,
  CloudToken,
  CloudTokenSource,
  WordCloudControls,
} from './types';

const SOURCE_ORDER: CloudTokenSource[] = [
  'basic',
  'education',
  'work',
  'project',
  'skill',
];

const createSeededRandom = (seed: number) => {
  let state = seed % 2147483647;
  if (state <= 0) {
    state += 2147483646;
  }
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
};

const estimateTokenBox = (
  token: CloudToken,
  original = false
): { w: number; h: number } => {
  const length = Array.from(token.text).length;
  const sizeFactor = 0.9 + token.weight * 0.16;
  return {
    // 宽度按中文全宽字估算，为相邻长词保留阅读间距。
    w: Math.min(
      original ? 34 : 44,
      6 + length * (original ? 1.12 : 1.8) * sizeFactor
    ),
    h: 4.6 + sizeFactor * 2.8,
  };
};

const isOverlapping = (
  candidate: { x: number; y: number; w: number; h: number },
  placed: CloudLayoutNode[]
): boolean => {
  for (const item of placed) {
    const overlapX =
      Math.abs(candidate.x - item.x) < (candidate.w + item.w) / 2 + 0.55;
    const overlapY =
      Math.abs(candidate.y - item.y) < (candidate.h + item.h) / 2 + 0.55;
    if (overlapX && overlapY) {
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
  return (
    Math.abs(candidate.x - 50) < 15.5 + candidate.w / 2 &&
    Math.abs(candidate.y - 50) < 11.5 + candidate.h / 2
  );
};

export const buildWordCloudLayout = (
  tokens: CloudToken[],
  controls: WordCloudControls,
  /** 原始几何只用于恢复预览；默认不改变其他词云布局。 */
  geometry: 'current' | 'original' = 'current'
): CloudLayoutNode[] => {
  if (tokens.length === 0) {
    return [];
  }

  const random = createSeededRandom(controls.seed);
  const spreadFactor = 0.7 + (controls.spread / 100) * 0.78;
  const fontScaleFactor = 0.84 + (controls.fontScale / 100) * 0.44;
  const sortedTokens = [...tokens].sort((a, b) => b.weight - a.weight);
  const centerToken = sortedTokens[0];
  const centerSize = estimateTokenBox(
    {
      ...centerToken,
      weight: Math.max(centerToken.weight, 4),
    },
    geometry === 'original'
  );
  const placed: CloudLayoutNode[] = [
    {
      id: 'center',
      token: centerToken,
      x: 50,
      y: 50,
      w: centerSize.w * 1.18,
      h: centerSize.h * 1.36,
      scale: 1,
      isCenter: true,
    },
  ];

  const rest = sortedTokens.slice(1);
  for (const [index, token] of rest.entries()) {
    const base = estimateTokenBox(token, geometry === 'original');
    const box = {
      w: base.w * fontScaleFactor,
      h: base.h * fontScaleFactor,
    };
    // 椭圆星群基准半径：少量关键词也围绕中心铺开，低权重词向外退一层。
    const baseRadius =
      (geometry === 'original'
        ? 18 + index * 0.32 + (4 - token.weight) * 3.2
        : 24 + index * 0.6 + (4 - token.weight) * 1.8) * spreadFactor;
    const scales = [1, 0.93, 0.86, 0.79];
    let inserted = false;

    for (const scale of scales) {
      const w = box.w * scale;
      const h = box.h * scale;

      for (let step = 0; step < 640; step += 1) {
        const jitter = (random() - 0.5) * 0.3;
        const angle =
          (((index + 3) * 41 + step * 9.4 + jitter) * Math.PI) / 180;
        const radius = baseRadius + Math.floor(step / 54) * spreadFactor;
        const x = 50 + Math.cos(angle) * radius;
        const y =
          50 +
          Math.sin(angle) * radius * (geometry === 'original' ? 0.7 : 0.82);
        const candidate = { x, y, w, h };
        const outOfBounds =
          x - w / 2 < 6 || x + w / 2 > 94 || y - h / 2 < 9 || y + h / 2 > 91;
        if (outOfBounds || inCenterProtectedZone(candidate)) {
          continue;
        }
        if (isOverlapping(candidate, placed)) {
          continue;
        }
        placed.push({
          id: `${token.fieldKey}-${index}`,
          token,
          ...candidate,
          scale,
          isCenter: false,
        });
        inserted = true;
        break;
      }
      if (inserted) {
        break;
      }
    }

    if (inserted) {
      continue;
    }

    for (let gy = 10; gy <= 90; gy += 1.8) {
      let matched = false;
      for (let gx = 8; gx <= 92; gx += 1.8) {
        const candidate = {
          x: gx + (random() - 0.5) * 0.6,
          y: gy + (random() - 0.5) * 0.6,
          w: box.w * 0.74,
          h: box.h * 0.74,
        };
        if (
          inCenterProtectedZone(candidate) ||
          isOverlapping(candidate, placed)
        ) {
          continue;
        }
        placed.push({
          id: `${token.fieldKey}-${index}`,
          token,
          ...candidate,
          scale: 0.74,
          isCenter: false,
        });
        inserted = true;
        matched = true;
        break;
      }
      if (matched) {
        break;
      }
    }

    if (!inserted) {
      const fallback = {
        x: 10 + ((index * 7) % 80),
        y: 12 + ((index * 9) % 76),
        w: box.w * 0.7,
        h: box.h * 0.7,
      };
      placed.push({
        id: `${token.fieldKey}-${index}`,
        token,
        ...fallback,
        scale: 0.7,
        isCenter: false,
      });
    }
  }

  return placed;
};

const canAddEdge = (
  edgeSet: Set<string>,
  from: number,
  to: number
): boolean => {
  const key = from < to ? `${from}-${to}` : `${to}-${from}`;
  return !edgeSet.has(key);
};

const addEdge = (
  edges: CloudEdge[],
  edgeSet: Set<string>,
  degree: number[],
  from: number,
  to: number
) => {
  const a = Math.min(from, to);
  const b = Math.max(from, to);
  const key = `${a}-${b}`;
  edgeSet.add(key);
  edges.push({ from: a, to: b });
  degree[a] += 1;
  degree[b] += 1;
};

const lineCrossesCenterProtectedZone = (
  from: CloudLayoutNode,
  to: CloudLayoutNode
): boolean => {
  const radiusX = 19;
  const radiusY = 14;
  for (let t = 0; t <= 1; t += 0.08) {
    const x = from.x + (to.x - from.x) * t;
    const y = from.y + (to.y - from.y) * t;
    const nx = (x - 50) / radiusX;
    const ny = (y - 50) / radiusY;
    if (nx * nx + ny * ny <= 1) {
      return true;
    }
  }
  return false;
};

export const buildWordCloudEdges = (
  layout: CloudLayoutNode[],
  controls: WordCloudControls
): CloudEdge[] => {
  if (layout.length < 2) {
    return [];
  }

  const edges: CloudEdge[] = [];
  const edgeSet = new Set<string>();
  const degree = new Array(layout.length).fill(0);
  const sameThreshold = 260 + controls.lineDensity * 8;
  const bridgeThreshold = 380 + controls.lineDensity * 7;
  const maxDegree = 2 + Math.floor(controls.lineDensity / 18);
  const sameLinksPerNode = 1 + Math.floor(controls.lineDensity / 20);
  const maxBridges = Math.max(2, Math.floor(controls.lineDensity / 10));

  for (let i = 0; i < layout.length; i += 1) {
    if (layout[i].isCenter) {
      continue;
    }
    if (degree[i] >= maxDegree) {
      continue;
    }
    const candidates: Array<{ index: number; d2: number }> = [];
    for (let j = 0; j < layout.length; j += 1) {
      if (i === j || degree[j] >= maxDegree) {
        continue;
      }
      if (layout[j].isCenter) {
        continue;
      }
      if (layout[i].token.source !== layout[j].token.source) {
        continue;
      }
      const dx = layout[i].x - layout[j].x;
      const dy = layout[i].y - layout[j].y;
      const d2 = dx * dx + dy * dy;
      if (d2 > sameThreshold) {
        continue;
      }
      candidates.push({ index: j, d2 });
    }
    candidates.sort((a, b) => a.d2 - b.d2);
    let linked = 0;
    for (const candidate of candidates) {
      if (linked >= sameLinksPerNode || degree[i] >= maxDegree) {
        break;
      }
      if (!canAddEdge(edgeSet, i, candidate.index)) {
        continue;
      }
      if (degree[candidate.index] >= maxDegree) {
        continue;
      }
      if (lineCrossesCenterProtectedZone(layout[i], layout[candidate.index])) {
        continue;
      }
      addEdge(edges, edgeSet, degree, i, candidate.index);
      linked += 1;
    }
  }

  const sameSourceEdgeCount = edges.length;
  const bridgeCap = Math.min(
    maxBridges,
    Math.max(1, Math.floor(sameSourceEdgeCount * 0.8))
  );

  let bridgeCount = 0;
  for (let s1 = 0; s1 < SOURCE_ORDER.length; s1 += 1) {
    for (let s2 = s1 + 1; s2 < SOURCE_ORDER.length; s2 += 1) {
      if (bridgeCount >= bridgeCap) {
        break;
      }
      let bestFrom = -1;
      let bestTo = -1;
      let bestDistance = Number.POSITIVE_INFINITY;

      for (let i = 0; i < layout.length; i += 1) {
        if (layout[i].token.source !== SOURCE_ORDER[s1]) {
          continue;
        }
        if (layout[i].isCenter) {
          continue;
        }
        if (degree[i] >= maxDegree + 1) {
          continue;
        }
        for (let j = 0; j < layout.length; j += 1) {
          if (layout[j].token.source !== SOURCE_ORDER[s2]) {
            continue;
          }
          if (layout[j].isCenter) {
            continue;
          }
          if (degree[j] >= maxDegree + 1 || !canAddEdge(edgeSet, i, j)) {
            continue;
          }
          const dx = layout[i].x - layout[j].x;
          const dy = layout[i].y - layout[j].y;
          const d2 = dx * dx + dy * dy;
          if (d2 < bestDistance) {
            bestDistance = d2;
            bestFrom = i;
            bestTo = j;
          }
        }
      }

      if (
        bestFrom >= 0 &&
        bestTo >= 0 &&
        bestDistance < bridgeThreshold &&
        !lineCrossesCenterProtectedZone(layout[bestFrom], layout[bestTo]) &&
        canAddEdge(edgeSet, bestFrom, bestTo)
      ) {
        addEdge(edges, edgeSet, degree, bestFrom, bestTo);
        bridgeCount += 1;
      }
    }
  }

  return edges;
};
