export type CloudToken = {
  text: string;
  weight: 'lg' | 'md' | 'sm';
  source: 'basic' | 'education' | 'work' | 'project' | 'skill';
};

export type PlacedCloudToken = {
  token: CloudToken;
  x: number;
  y: number;
  w: number;
  h: number;
  scale: number;
};

export type CloudEdge = {
  from: number;
  to: number;
};

export type CloudTheme = 'resume' | 'job';

export type CloudControls = {
  spread: number;
  lineDensity: number;
  colorIntensity: number;
  fontScale: number;
};
