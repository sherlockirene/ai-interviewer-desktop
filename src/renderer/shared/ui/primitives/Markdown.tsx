import { Check, Copy } from 'lucide-react';
// Shared markdown renderer primitive with sanitization and code highlighting.
import * as React from 'react';
import ReactMarkdown from 'react-markdown';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';
import remarkGfm from 'remark-gfm';
import { UI_SURFACE } from 'renderer/shared/ui/shared/ui/surfaceStyles';
import { prismTheme } from './prismTheme';

export type MarkdownText = {
  placeholder: string;
  codeFallbackLabel: string;
  copy: string;
  copied: string;
  copyAria: string;
  linkPrefix: string;
};

export interface MarkdownProps {
  content: string;
  text?: Partial<MarkdownText>;
  className?: string;
  compact?: boolean;
  inheritFontSize?: boolean;
  inheritLineHeight?: boolean;
}

const DEFAULT_TEXT: MarkdownText = {
  placeholder: 'No content available.',
  codeFallbackLabel: 'code',
  copy: 'Copy',
  copied: 'Copied',
  copyAria: 'Copy code block',
  linkPrefix: 'Open link: ',
};

const markdownSanitizeSchema = {
  ...defaultSchema,
  tagNames: [
    ...(defaultSchema.tagNames ?? []),
    'table',
    'thead',
    'tbody',
    'tr',
    'th',
    'td',
  ],
  attributes: {
    ...(defaultSchema.attributes ?? {}),
    code: [
      ...((defaultSchema.attributes?.code ?? []) as Array<
        string | [string, ...unknown[]]
      >),
      ['className', /^language-[\w-]+$/],
    ],
    a: [
      ...((defaultSchema.attributes?.a ?? []) as Array<
        string | [string, ...unknown[]]
      >),
      'href',
      'title',
      'target',
      'rel',
    ],
  },
  protocols: {
    ...(defaultSchema.protocols ?? {}),
    href: ['http', 'https', 'mailto'],
  },
};

const parseCodeLanguage = (className?: string): string | null => {
  if (!className) {
    return null;
  }
  const matched = /language-([\w-]+)/.exec(className);
  return matched?.[1] ?? null;
};

type CodeBlockProps = {
  code: string;
  language: string | null;
  text: MarkdownText;
};

const CodeBlock = ({ code, language, text }: CodeBlockProps) => {
  const [copied, setCopied] = React.useState(false);
  const timeoutRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    return () => {
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  const handleCopy = async () => {
    if (!navigator.clipboard) {
      return;
    }
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
      }
      timeoutRef.current = window.setTimeout(() => {
        setCopied(false);
      }, 1_500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className={`overflow-hidden rounded-lg ${UI_SURFACE.surface2} ${UI_SURFACE.ring}`}
    >
      <div
        className={`flex items-center justify-between px-3 py-1 text-[length:var(--ui-font-size-11px)] ${UI_SURFACE.textMuted}`}
      >
        <span className="select-text">
          {language ?? text.codeFallbackLabel}
        </span>
        <button
          type="button"
          onClick={() => {
            void handleCopy();
          }}
          className={`flex items-center gap-1 rounded-sm px-1.5 py-0.5 text-[length:var(--ui-font-size-11px)] transition hover:bg-[var(--ui-neutral-hover)] ${UI_SURFACE.textPrimary}`}
          aria-label={text.copyAria}
        >
          {copied ? (
            <Check className="h-3 w-3" />
          ) : (
            <Copy className="h-3 w-3" />
          )}
          {copied ? text.copied : text.copy}
        </button>
      </div>
      <SyntaxHighlighter
        language={language ?? 'text'}
        style={prismTheme}
        customStyle={{
          margin: 0,
          background: 'transparent',
          fontSize: '12px',
          lineHeight: '1.6',
          padding: '12px',
        }}
        codeTagProps={{ className: 'font-mono' }}
        wrapLongLines={true}
      >
        {code}
      </SyntaxHighlighter>
    </div>
  );
};

export const Markdown = ({
  content,
  text,
  className,
  compact = false,
  inheritFontSize = false,
  inheritLineHeight = false,
}: MarkdownProps) => {
  const mergedText: MarkdownText = {
    ...DEFAULT_TEXT,
    ...(text ?? {}),
  };

  if (!content.trim()) {
    return (
      <p
        data-primitive-markdown="true"
        className={`select-text ${inheritFontSize ? '' : 'text-sm'} ${UI_SURFACE.textMuted}`}
      >
        {mergedText.placeholder}
      </p>
    );
  }

  return (
    <div
      data-primitive-markdown="true"
      className={[
        compact ? 'space-y-1.5' : 'space-y-3',
        inheritFontSize ? '' : 'text-sm',
        UI_SURFACE.textPrimary,
        className ?? '',
      ].join(' ')}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[[rehypeSanitize, markdownSanitizeSchema]]}
        components={{
          p: ({ children }) => (
            <p
              className={[
                'whitespace-pre-wrap select-text',
                inheritLineHeight ? '' : compact ? 'leading-6' : 'leading-7',
              ].join(' ')}
            >
              {children}
            </p>
          ),
          ul: ({ children }) => (
            <ul
              className={`list-disc space-y-1 pl-5 ${UI_SURFACE.textSecondary}`}
            >
              {children}
            </ul>
          ),
          ol: ({ children }) => (
            <ol
              className={`list-decimal space-y-1 pl-5 ${UI_SURFACE.textSecondary}`}
            >
              {children}
            </ol>
          ),
          li: ({ children }) => <li className="select-text">{children}</li>,
          blockquote: ({ children }) => (
            <blockquote className="rounded-r-lg border-l border-[var(--ui-border)] pl-3 italic text-[var(--ui-text-primary)]">
              {children}
            </blockquote>
          ),
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noreferrer noopener"
              title={`${mergedText.linkPrefix}${href ?? ''}`}
              className="underline decoration-[var(--ui-border)] underline-offset-2 hover:text-[var(--ui-text-primary)]"
            >
              {children}
            </a>
          ),
          code: ({ className: codeClassName, children, ...props }) => {
            const codeText = String(children ?? '');
            const isInline = !codeClassName && !codeText.includes('\n');
            if (isInline) {
              return (
                <code
                  {...props}
                  className={`rounded bg-[var(--ui-surface-raised)] px-1 py-0.5 font-mono text-xs ${UI_SURFACE.textPrimary}`}
                >
                  {codeText}
                </code>
              );
            }
            const normalizedCode = codeText.replace(/\n$/, '');
            const language = parseCodeLanguage(codeClassName);
            return (
              <CodeBlock
                code={normalizedCode}
                language={language}
                text={mergedText}
              />
            );
          },
          table: ({ children, ...props }) => (
            <div className="my-2 overflow-x-auto whitespace-normal">
              <table className="w-full text-sm border-collapse" {...props}>
                {children}
              </table>
            </div>
          ),
          thead: ({ children, ...props }) => (
            <thead className="bg-[var(--ui-surface-raised)]" {...props}>
              {children}
            </thead>
          ),
          th: ({ children, ...props }) => (
            <th
              className="border border-[var(--ui-border)] px-3 py-1.5 text-left font-semibold text-[var(--ui-text-primary)]"
              {...props}
            >
              {children}
            </th>
          ),
          td: ({ children, ...props }) => (
            <td
              className="border border-[var(--ui-border)] px-3 py-1.5 text-[var(--ui-text-primary)]"
              {...props}
            >
              {children}
            </td>
          ),
          tr: ({ children, ...props }) => (
            <tr
              className="border-b border-[var(--ui-border)] hover:bg-[var(--ui-neutral-hover)]"
              {...props}
            >
              {children}
            </tr>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
};
