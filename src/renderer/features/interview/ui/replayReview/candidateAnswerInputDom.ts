const PARTIAL_TRANSCRIPT_SELECTOR =
  '[data-practice-partial-transcript], [data-practice-partial-caret]';

export const readCandidateAnswerInputText = (input: HTMLElement) => {
  const clone = input.cloneNode(true) as HTMLElement;
  for (const node of clone.querySelectorAll(PARTIAL_TRANSCRIPT_SELECTOR)) {
    node.remove();
  }

  const partial = input.querySelector<HTMLElement>(PARTIAL_TRANSCRIPT_SELECTOR);
  const previousDisplay = partial?.style.display;
  if (partial) partial.style.display = 'none';
  const renderedText =
    typeof input.innerText === 'string' ? input.innerText : null;
  if (partial) partial.style.display = previousDisplay ?? '';

  if (renderedText !== null) return renderedText;
  return clone.textContent ?? '';
};

const getCaretOffset = (input: HTMLElement) => {
  const selection = window.getSelection();
  const focusNode = selection?.focusNode;
  if (
    !selection ||
    !focusNode ||
    (focusNode !== input && !input.contains(focusNode))
  ) {
    return null;
  }

  const range = document.createRange();
  range.selectNodeContents(input);
  range.setEnd(focusNode, selection.focusOffset);
  const precedingContents = range.cloneContents();
  for (const node of precedingContents.querySelectorAll(
    PARTIAL_TRANSCRIPT_SELECTOR
  )) {
    node.remove();
  }
  return precedingContents.textContent?.length ?? 0;
};

const restoreCaret = (input: HTMLElement, offset: number) => {
  const selection = window.getSelection();
  if (!selection) return;

  const answerTextNode = Array.from(input.childNodes).find(
    node => node.nodeType === Node.TEXT_NODE
  );
  const range = document.createRange();
  if (answerTextNode) {
    const textNode = answerTextNode as Text;
    const safeOffset = Math.min(offset, textNode.length);
    range.setStart(textNode, safeOffset);
    range.setEnd(textNode, safeOffset);
  } else {
    range.setStart(input, 0);
    range.setEnd(input, 0);
  }
  selection.removeAllRanges();
  selection.addRange(range);
};

export const syncCandidateAnswerInput = (
  input: HTMLElement,
  answerText: string,
  partialTranscript: string | undefined,
  readOnly: boolean
) => {
  const hadPartialTranscript = Boolean(
    input.querySelector('[data-practice-partial-transcript]')
  );
  const hasPartialTranscript = !readOnly && Boolean(partialTranscript?.trim());
  const hadFocus = document.activeElement === input;
  const caretOffset = hadFocus ? getCaretOffset(input) : null;
  const previousAnswerText =
    hadFocus && hadPartialTranscript ? readCandidateAnswerInputText(input) : '';
  const caretWasAtAnswerEnd =
    caretOffset !== null && caretOffset === previousAnswerText.length;
  const content: Node[] = [];
  if (answerText) content.push(document.createTextNode(answerText));

  if (hasPartialTranscript) {
    const partial = document.createElement('span');
    partial.setAttribute('aria-live', 'polite');
    partial.className = 'practice-partial-transcript';
    partial.contentEditable = 'false';
    partial.dataset.practicePartialTranscript = '';
    partial.textContent = partialTranscript ?? '';

    const caret = document.createElement('span');
    caret.setAttribute('aria-hidden', 'true');
    caret.className = 'practice-partial-caret';
    caret.contentEditable = 'false';
    caret.dataset.practicePartialCaret = '';

    content.push(partial, caret);
  }

  input.replaceChildren(...content);
  if (hadFocus && caretOffset !== null) {
    const nextCaretOffset =
      hadPartialTranscript && !hasPartialTranscript && caretWasAtAnswerEnd
        ? answerText.length
        : caretOffset;
    restoreCaret(input, nextCaretOffset);
  }
};
