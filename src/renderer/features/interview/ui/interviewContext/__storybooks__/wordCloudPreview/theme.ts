import type { CloudTheme, CloudToken } from './types';

export const textSizeClass: Record<CloudToken['weight'], string> = {
  lg: 'text-[20px]',
  md: 'text-[14px]',
  sm: 'text-[12px]',
};

export const sourceToneClassByTheme: Record<
  CloudTheme,
  Record<CloudToken['source'], string>
> = {
  resume: {
    basic: 'text-emerald-200',
    education: 'text-amber-200',
    work: 'text-cyan-200',
    project: 'text-fuchsia-200',
    skill: 'text-sky-200',
  },
  job: {
    basic: 'text-sky-200',
    education: 'text-indigo-200',
    work: 'text-cyan-200',
    project: 'text-violet-200',
    skill: 'text-blue-200',
  },
};

export const themeConfig: Record<
  CloudTheme,
  {
    shellBg: string;
    lineStart: string;
    lineMid: string;
    lineEnd: string;
    centerGlow: string;
    star: string;
    starShape: string;
    sliderAccent: string;
  }
> = {
  resume: {
    shellBg:
      'bg-[radial-gradient(circle_at_24%_24%,rgba(16,185,129,0.14),transparent_52%),radial-gradient(circle_at_72%_68%,rgba(56,189,248,0.12),transparent_54%),linear-gradient(150deg,rgba(14,19,31,0.96),rgba(9,11,18,0.98))]',
    lineStart: 'rgba(56,189,248,0.56)',
    lineMid: 'rgba(196,181,253,0.52)',
    lineEnd: 'rgba(251,191,36,0.48)',
    centerGlow: 'bg-cyan-200/14',
    star: 'bg-cyan-100/45',
    starShape: 'rounded-full',
    sliderAccent: 'accent-cyan-300',
  },
  job: {
    shellBg:
      'bg-[radial-gradient(circle_at_26%_72%,rgba(99,102,241,0.15),transparent_50%),radial-gradient(circle_at_76%_22%,rgba(244,114,182,0.12),transparent_52%),linear-gradient(150deg,rgba(13,16,29,0.96),rgba(8,10,18,0.98))]',
    lineStart: 'rgba(99,102,241,0.56)',
    lineMid: 'rgba(125,211,252,0.5)',
    lineEnd: 'rgba(244,114,182,0.46)',
    centerGlow: 'bg-indigo-200/14',
    star: 'bg-indigo-100/45',
    starShape: 'rotate-45 rounded-[1px]',
    sliderAccent: 'accent-indigo-300',
  },
};
