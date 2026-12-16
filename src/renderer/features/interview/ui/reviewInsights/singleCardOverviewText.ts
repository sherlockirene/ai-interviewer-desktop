// 单卡概览图表共享的本地化文案。
import { createI18nTextProxy } from 'i18n/proxyText';

export const SINGLE_CARD_OVERVIEW_TEXT = createI18nTextProxy(
  'interview',
  'reviewInsights.singleCard.overview',
  {
    activeDimension: '当前关注',
    candidateModeDescription:
      '综合分数缺口与维度权重，定位最值得优先改善的能力。',
    candidateModeTitle: '改进杠杆',
    candidateLeveragePrefix: '当前最值得优先改善',
    candidateLeverageMiddle: '，补齐这一维度理论上可为总分释放约',
    candidateLeverageSuffix: '分提升空间。',
    candidateOpportunityTooltip: '理论总分空间',
    contributionDescription:
      '右侧数值为“实际贡献 / 权重上限”；越接近上限，权重利用越充分。',
    contributionTitle: '加权贡献',
    exactDescription:
      '圆环长度表示 0–100 分；红色 <60、黄色 60–74、蓝色 75–89、绿色 90–100。',
    exactTitle: '精确分值',
    interviewerModeDescription:
      '汇总当前回答提供的正向、混合、负向与不足信号。',
    interviewerModeTitle: '岗位能力信号',
    interviewerLeverageDescription:
      '按当前维度得分和权重展示对总分的加权差值，帮助优先核验关键项；不是提分预测。',
    interviewerLeverageTitle: '加权得分差',
    interviewerWeightedGapPrefix: '当前加权差值最大的是',
    interviewerWeightedGapMiddle: '，与权重上限相差约',
    interviewerWeightedGapSuffix:
      '分；这是当前评分的加权差值，不代表后续提分预测。',
    interviewerGuidance: '建议追问',
    interviewerOpportunityTooltip: '当前加权差值',
    contributionScore: '贡献分',
    improvementSpace: '提升空间',
    guidance: '改进建议',
    guidanceMissing: '当前维度的改进建议暂缺。',
    interviewerLeveragePrefix: '当前最值得优先核验',
    interviewerLeverageMiddle: '，该维度约有',
    interviewerLeverageSuffix: '分的总分证据空间尚未确认。',
    radarDescription:
      '形状反映能力均衡度；红色 <60、黄色 60–74、蓝色 75–89、绿色 90–100，点击维度查看证据与建议。',
    radarDimensionMissing: '暂缺',
    radarEmpty: '五维评分暂缺',
    radarTitle: '五维能力轮廓',
    totalScore: '单卡总分',
    totalScoreMissing: '暂缺',
    totalScoreMaximum: '/ 100',
    scoreBand: {
      gap: '存在关键缺口',
      partial: '部分命中',
      good: '表现良好',
      strong: '表现扎实',
    },
    dimensionMissing: '缺失',
    weight: '权重',
    aria: {
      weightedContribution: '加权贡献',
      exactScore: '五维精确分值',
      improvementLeverage: '改进杠杆',
      interviewerScoreGap: '五维评分加权差值',
      signalDistribution: '岗位能力信号分布',
      radar: '五维回答质量雷达图',
    },
  }
);
