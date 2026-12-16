import { dispatchUserAction } from '../../state/interviewActionHandlers';
import type { InterviewActionContext } from '../../state/interviewActionHandlers';
import type { IntentRuleResult } from '../../state/interviewIntentRules';
// interviewIntentDispatcher forwards user intents to action handlers.
import type { InterviewUserAction } from '../../types/InterviewApplicationTypes';

export const dispatchInterviewIntent = async (
  context: InterviewActionContext,
  action: InterviewUserAction,
  ruleResult: IntentRuleResult
): Promise<void> => {
  if (ruleResult.decision === 'ignored') {
    return;
  }
  await dispatchUserAction(context, action);
};
