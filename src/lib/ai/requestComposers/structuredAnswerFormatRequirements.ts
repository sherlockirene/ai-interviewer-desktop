// 面试问答任务的结构化输出约束；该模块只能包含浏览器可安全加载的纯数据。

/** 面试问答任务专用的 JSON 输出指令，不属于 Provider 公共字段。 */
export const STRUCTURED_ANSWER_FORMAT_REQUIREMENTS = [
  'Respond with a JSON object containing:',
  '- "summary": one concise sentence',
  '- "keyPoints": array of 3-5 bullet point strings',
  '- "explanation": string explaining the reasoning, trade-offs, and applicable boundaries in natural language. Do not merely repeat summary/keyPoints.',
  'Include all three fields with meaningful content.',
  'Only when relevant to the question, include copy-pastable code / formulas / commands / config in explanation. Markdown code fences are allowed; do not invent code for non-code questions.',
  'Language: Chinese only (except code keywords).',
  'MUST 使用中文回答！',
].join('\n');
