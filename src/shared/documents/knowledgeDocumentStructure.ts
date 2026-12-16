// 中文：把解析器正文转换成可追溯的文档结构单元。
import type { KnowledgeDocumentUnit } from './knowledgeDocumentStructureTypes';
import { isReferenceOnlyText } from './knowledgeReferenceOnlyText';
export type {
  KnowledgeDocumentContentKind,
  KnowledgeDocumentUnit,
} from './knowledgeDocumentStructureTypes';

/** 中文：逐行解析所需的原始位置和不含换行符的内容。 */
interface SourceLine {
  /** 中文：行内容在页面正文中的起点。 */
  start: number;
  /** 中文：行结束位置，包含行尾换行符。 */
  end: number;
  /** 中文：不包含 CR/LF 的原始行文字。 */
  text: string;
}

/** 中文：已识别标题的级别及显示文字。 */
interface MarkdownHeading {
  /** 中文：Markdown 标题井号层级。 */
  level: number;
  /** 中文：去除 Markdown 围栏后的标题文字。 */
  text: string;
}

/** 中文：当前文档路径上的标题及层级。 */
interface KnowledgeDocumentSection {
  /** 中文：Markdown 标题井号层级。 */
  level: number;
  /** 中文：用于章节路径和向量上下文的标题文字。 */
  text: string;
}

/** 中文：问句标题先暂存，只有紧接正文时才形成问答单元。 */
interface PendingQuestion {
  /** 中文：Markdown 问题标题在原文中的起点。 */
  sourceStart: number;
  /** 中文：用于 Embedding 的问题标题原文。 */
  text: string;
  /** 中文：问题所属父章节路径。 */
  sectionPath: string[];
}

const readLines = (
  /** 中文：保留原始换行位置的一页正文。 */
  text: string
): SourceLine[] => {
  const lines: SourceLine[] = [];
  let start = 0;
  while (start < text.length) {
    const newline = text.indexOf('\n', start);
    const end = newline < 0 ? text.length : newline + 1;
    lines.push({
      start,
      end,
      text: text.slice(start, newline < 0 ? end : newline).replace(/\r$/, ''),
    });
    start = end;
  }
  return lines;
};

const isQuestionHeading = (
  /** 中文：已去除 Markdown 标题语法的标题文字。 */
  heading: string
): boolean =>
  /[?？]\s*$/.test(heading) || /^(?:Q(?:uestion)?|问题)\s*[:：]/i.test(heading);

const cleanHeading = (
  /** 中文：当前原始 Markdown 行。 */
  line: string
): MarkdownHeading | null => {
  const match = line.match(/^ {0,3}(#{1,6})\s+(.+?)\s*#*\s*$/);
  return match ? { level: match[1].length, text: match[2].trim() } : null;
};

const tableLine = (
  /** 中文：候选 Markdown 表格行。 */
  line: string
): boolean => /^\s*\|.*\|\s*$/.test(line);

/** 中文：识别独立成段的文件引用；它是来源线索，不是可检索知识正文。 */
const isStandaloneSourceFileReference = (
  /** 中文：Markdown 解析器刚读取的完整段落。 */
  paragraph: string
): boolean => {
  const match = paragraph
    .trim()
    .match(
      /^(?:文件|文件名|源文件|源码文件|代码文件|file(?:\s+name)?)\s*[:：]\s*(?:`([^`]+)`|(.+))$/i
    );
  const target = (match?.[1] ?? match?.[2])?.trim();
  if (!target) return false;
  const filename = target.replace(/\\/g, '/').split('/').at(-1) ?? '';
  return /^[^.\s][^/]*\.[A-Za-z0-9]{1,12}$/.test(filename);
};

/**
 * 中文：只解析 Markdown 明确表达的标题、问答、代码围栏和表格；
 * 其他格式不会借用这些启发式规则。
 * @param text 一页已解析的原始 Markdown 正文。
 */
export const parseMarkdownKnowledgeUnits = (
  text: string
): KnowledgeDocumentUnit[] => {
  const lines = readLines(text);
  const units: KnowledgeDocumentUnit[] = [];
  const sections: KnowledgeDocumentSection[] = [];
  let paragraphStart: number | null = null;
  let paragraphEnd = 0;
  let pendingQuestion: PendingQuestion | null = null;

  const flushParagraph = (): void => {
    if (paragraphStart === null) return;
    const paragraphText = text.slice(paragraphStart, paragraphEnd);
    if (
      isReferenceOnlyText(paragraphText) ||
      (!pendingQuestion && isStandaloneSourceFileReference(paragraphText))
    ) {
      paragraphStart = null;
      return;
    }
    if (pendingQuestion) {
      units.push({
        text: `${pendingQuestion.text}\n${paragraphText}`,
        sourceStart: pendingQuestion.sourceStart,
        sourceEnd: paragraphEnd,
        contentKind: 'question_answer',
        sectionPath: pendingQuestion.sectionPath,
        questionText: pendingQuestion.text,
        answerSourceStart: paragraphStart,
      });
      pendingQuestion = null;
    } else {
      units.push({
        text: paragraphText,
        sourceStart: paragraphStart,
        sourceEnd: paragraphEnd,
        contentKind: 'prose',
        sectionPath: sections.map(section => section.text),
      });
    }
    paragraphStart = null;
  };

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (!line) continue;
    const fence = line.text.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (fence) {
      flushParagraph();
      pendingQuestion = null;
      const openingMarker = fence[1];
      const openingFence = `${openingMarker}${fence[2]}`.trimEnd();
      const closingPattern = new RegExp(
        `^ {0,3}${openingMarker[0]}{${openingMarker.length},}\\s*$`
      );
      let closingLine = index + 1;
      while (
        closingLine < lines.length &&
        !closingPattern.test(lines[closingLine]?.text ?? '')
      ) {
        closingLine += 1;
      }
      const close = lines[closingLine];
      if (!close) {
        const raw = text.slice(line.start, text.length);
        units.push({
          text: raw,
          sourceStart: line.start,
          sourceEnd: text.length,
          contentKind: 'code',
          sectionPath: sections.map(section => section.text),
          codeOpeningFence: openingFence,
          codeClosingFence: openingMarker,
          codeLanguage: fence[2].trim().split(/\s+/, 1)[0] || undefined,
          codeBodyStart: line.end,
          codeBodyEnd: text.length,
        });
        break;
      }
      let bodyEnd = close.start;
      if (bodyEnd > line.end && text[bodyEnd - 1] === '\n') bodyEnd -= 1;
      if (bodyEnd > line.end && text[bodyEnd - 1] === '\r') bodyEnd -= 1;
      units.push({
        text: text.slice(line.start, close.end),
        sourceStart: line.start,
        sourceEnd: close.end,
        contentKind: 'code',
        sectionPath: sections.map(section => section.text),
        codeOpeningFence: openingFence,
        codeClosingFence: openingMarker,
        codeLanguage: fence[2].trim().split(/\s+/, 1)[0] || undefined,
        codeBodyStart: line.end,
        codeBodyEnd: bodyEnd,
      });
      index = closingLine;
      continue;
    }

    const heading = cleanHeading(line.text);
    if (heading) {
      flushParagraph();
      if (isQuestionHeading(heading.text)) {
        pendingQuestion = {
          sourceStart: line.start,
          text: text.slice(line.start, line.end).trim(),
          sectionPath: sections.map(section => section.text),
        };
      } else {
        pendingQuestion = null;
        while (
          sections.length > 0 &&
          (sections.at(-1)?.level ?? 0) >= heading.level
        ) {
          sections.pop();
        }
        sections.push(heading);
      }
      continue;
    }

    if (tableLine(line.text)) {
      flushParagraph();
      pendingQuestion = null;
      const start = line.start;
      let end = line.end;
      let rowsStart = line.end;
      let header = text.slice(line.start, line.end).trimEnd();
      if (
        index + 1 < lines.length &&
        tableLine(lines[index + 1]?.text ?? '') &&
        (lines[index + 1]?.text.includes('---') ?? false)
      ) {
        const separator = lines[index + 1];
        if (separator) {
          header = text.slice(line.start, separator.end).trimEnd();
          end = separator.end;
          rowsStart = separator.end;
          index += 1;
        }
      }
      while (
        index + 1 < lines.length &&
        tableLine(lines[index + 1]?.text ?? '')
      ) {
        index += 1;
        end = lines[index]?.end ?? end;
      }
      units.push({
        text: text.slice(start, end),
        sourceStart: start,
        sourceEnd: end,
        contentKind: 'table',
        sectionPath: sections.map(section => section.text),
        tableHeader: header,
        tableRowsStart: rowsStart,
      });
      continue;
    }

    if (!line.text.trim()) {
      flushParagraph();
      continue;
    }
    if (paragraphStart === null) paragraphStart = line.start;
    paragraphEnd = line.end;
    if (paragraphEnd > 0 && text[paragraphEnd - 1] === '\n') {
      paragraphEnd -= 1;
    }
    if (paragraphEnd > 0 && text[paragraphEnd - 1] === '\r') {
      paragraphEnd -= 1;
    }
  }
  flushParagraph();
  return units;
};

/**
 * 中文：结构线索缺失时仅以空行建立普通正文边界。
 * @param text 一页 TXT、DOCX、PDF 或 OCR 解析后的正文。
 */
export const parsePlainKnowledgeUnits = (
  text: string
): KnowledgeDocumentUnit[] => {
  const units: KnowledgeDocumentUnit[] = [];
  let paragraphStart: number | null = null;
  let paragraphEnd = 0;
  const flushParagraph = (): void => {
    if (paragraphStart === null) return;
    const unitText = text.slice(paragraphStart, paragraphEnd).trimEnd();
    if (unitText.length > 0 && !isReferenceOnlyText(unitText)) {
      units.push({
        text: unitText,
        sourceStart: paragraphStart,
        sourceEnd: paragraphStart + unitText.length,
        contentKind: 'prose',
        sectionPath: [],
      });
    }
    paragraphStart = null;
  };

  for (const line of readLines(text)) {
    if (!line.text.trim()) {
      flushParagraph();
      continue;
    }
    if (paragraphStart === null) {
      paragraphStart =
        line.start + (line.text.length - line.text.trimStart().length);
    }
    paragraphEnd = line.end;
  }
  flushParagraph();
  return units;
};
