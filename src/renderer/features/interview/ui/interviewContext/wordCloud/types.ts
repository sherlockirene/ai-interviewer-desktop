import type {
  ExtractedJobInfo,
  ExtractedResumeInfo,
} from 'shared/interview-context/types';

export type CloudEntity = 'resume' | 'job';

export type CloudTokenSource =
  | 'basic'
  | 'education'
  | 'work'
  | 'project'
  | 'skill';

export type CloudToken = {
  text: string;
  weight: number;
  source: CloudTokenSource;
  confidence: number;
  fieldKey: string;
};

export type CloudLayoutNode = {
  id: string;
  token: CloudToken;
  x: number;
  y: number;
  w: number;
  h: number;
  scale: number;
  isCenter: boolean;
};

export type CloudEdge = {
  from: number;
  to: number;
};

export type WordCloudControls = {
  spread: number;
  lineDensity: number;
  colorIntensity: number;
  fontScale: number;
  seed: number;
};

export type CloudViewModel = {
  entity: CloudEntity;
  headline: string;
  tokens: CloudToken[];
  layout: CloudLayoutNode[];
  edges: CloudEdge[];
};

export type CloudStructuredInfo = ExtractedResumeInfo | ExtractedJobInfo;
