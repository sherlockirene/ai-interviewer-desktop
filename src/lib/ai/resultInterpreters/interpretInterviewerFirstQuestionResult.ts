// 面试官首题结构化结果解释器，负责把公共 JSON 解析结果收敛为建卡数据。

/** 首题参考答案；三个字段会一次性持久化到新卡片。 */
export type InterviewerFirstQuestionReferenceAnswer = {
  /** 参考答案的一句话摘要。 */
  summary: string;
  /** 面试官期望候选人覆盖的关键要点。 */
  keyPoints: string[];
  /** 供面试官查看的完整解释。 */
  explanation: string;
};

/** AI 生成首题的领域结果。 */
export type InterviewerFirstQuestionResult = {
  /** 第一张卡片展示的问题正文。 */
  questionText: string;
  /** 与问题同时写入卡片的参考答案。 */
  referenceAnswer: InterviewerFirstQuestionReferenceAnswer;
  /** 面试过程中应重点观察的能力维度。 */
  evaluationFocus: string[];
  /** AI 判断的题目难度。 */
  difficulty: 'basic' | 'intermediate' | 'advanced';
  /** 选取该题的简短依据，不包含模型推理过程。 */
  rationale: string;
};

const ERROR_CODE = 'invalid_interviewer_first_question';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const readString = (
  /** 待读取的结构化对象。 */ source: Record<string, unknown>,
  /** 目标字段名。 */ key: string
): string => (typeof source[key] === 'string' ? source[key].trim() : '');

const readStringArray = (
  /** 待读取的结构化对象。 */ source: Record<string, unknown>,
  /** 目标数组字段名。 */ key: string
): string[] => {
  const value = source[key];
  if (!Array.isArray(value)) return [];
  return value.flatMap(item =>
    typeof item === 'string' && item.trim() ? [item.trim()] : []
  );
};

/** 校验并解释统一结构化输出返回的首题对象。 */
export const interpretInterviewerFirstQuestionResult = (
  /** 已经由公共结构化输出层解析的 JSON 对象。 */ input: Record<string, unknown>
): InterviewerFirstQuestionResult => {
  const questionText = readString(input, 'questionText');
  if (!questionText) throw new Error(ERROR_CODE);

  const rawReference = input.referenceAnswer;
  const referenceAnswer = isRecord(rawReference) ? rawReference : {};
  const referenceSummary = readString(referenceAnswer, 'summary');
  const referenceKeyPoints = readStringArray(referenceAnswer, 'keyPoints');
  const referenceExplanation = readString(referenceAnswer, 'explanation');
  if (
    !referenceSummary ||
    referenceKeyPoints.length === 0 ||
    !referenceExplanation
  ) {
    throw new Error(ERROR_CODE);
  }
  const rawDifficulty = readString(input, 'difficulty');
  const difficulty = (['basic', 'intermediate', 'advanced'] as const).includes(
    rawDifficulty as 'basic' | 'intermediate' | 'advanced'
  )
    ? (rawDifficulty as InterviewerFirstQuestionResult['difficulty'])
    : 'intermediate';

  return {
    questionText,
    referenceAnswer: {
      summary: referenceSummary,
      keyPoints: referenceKeyPoints,
      explanation: referenceExplanation,
    },
    evaluationFocus: readStringArray(input, 'evaluationFocus'),
    difficulty,
    rationale: readString(input, 'rationale'),
  };
};
