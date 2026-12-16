import {
  Check,
  FileText,
  Maximize2,
  Pencil,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { KnowledgeRichEditor } from 'renderer/shared/ui/documents/KnowledgeRichEditor';

/** 中文：视觉验收数据；各字段模拟文件级真实统计，不连接生产数据。 */
const initialSources = [
  {
    id: 'cpp',
    name: 'C++ 设计模式',
    file: 'C++设计模式.md',
    provider: 'Ollama',
    model: 'embeddinggemma:latest',
    chunks: 276,
    date: '10 月 27 日',
    characters: '40,754',
    pages: '1',
    ocr: '0 页',
    embedding: '4.4 秒',
    writing: '278 毫秒',
    usage: '未返回',
  },
  {
    id: 'react',
    name: 'React 基础知识',
    file: 'React基础知识.pdf',
    provider: '阿里云',
    model: 'text-embedding-v4',
    chunks: 128,
    date: '10 月 26 日',
    characters: '18,245',
    pages: '24',
    ocr: '3 页',
    embedding: '2.1 秒',
    writing: '196 毫秒',
    usage: '1,245 字符',
  },
  {
    id: 'redux',
    name: 'Redux 问答',
    file: 'redux问答.md',
    provider: 'Ollama',
    model: 'embeddinggemma:latest',
    chunks: 84,
    date: '10 月 25 日',
    characters: '9,206',
    pages: '1',
    ocr: '0 页',
    embedding: '1.7 秒',
    writing: '82 毫秒',
    usage: '未返回',
  },
];
const mismatchReason =
  '此资料使用的 Embedding 模型与当前模型不一致，切换模型后可用于检索。';

/** 中文：文件级资料表格、导入状态和正文编辑的交互视觉预览。 */
export const KnowledgeSourcesPreview = () => {
  const [selected, setSelected] = useState<string[]>(['cpp']);
  const [rows, setRows] = useState(initialSources);
  const [more, setMore] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState('');
  const [deleting, setDeleting] = useState<string | null>(null);
  const [body, setBody] = useState(
    '问题：什么是 RAII？\n\n答案：将资源的生命周期绑定到对象的生命周期，通过构造函数获取资源，并在析构函数中释放资源。\n\n示例：\n\n```cpp\nstd::unique_ptr<int> value;\n```'
  );
  const [fullEditor, setFullEditor] = useState(false);
  const [bodyDraft, setBodyDraft] = useState('');
  const removeTarget = rows.find(row => row.id === deleting);
  return (
    <div className="settings-workspace">
      <div className="settings-workspace-content space-y-7 p-6 text-[var(--ui-text-primary)]">
        <section className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold">知识资料</h2>
              <p className="mt-1 text-xs text-[var(--ui-text-secondary)]">
                选择参与检索的资料，可随时调整。
              </p>
            </div>
            <button
              type="button"
              onClick={() => setMore(!more)}
              className="rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-2.5 py-1.5 text-xs text-[var(--ui-text-secondary)] hover:text-[var(--ui-text-primary)]"
            >
              {more ? '收起详情列' : '查看更多列'}
            </button>
          </div>
          <div className="overflow-x-auto rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-card)]">
            <table
              style={{ minWidth: more ? 1170 : 660 }}
              className="w-full border-separate border-spacing-0 text-left text-xs"
            >
              <thead className="text-[var(--ui-text-subtle)]">
                <tr>
                  <th className="border-b border-[var(--ui-border)] px-4 py-3 font-normal">
                    检索
                  </th>
                  <th className="border-b border-[var(--ui-border)] py-3 font-normal">
                    资料名称
                  </th>
                  <th className="border-b border-[var(--ui-border)] py-3 font-normal">
                    Embedding
                  </th>
                  <th className="border-b border-[var(--ui-border)] py-3 font-normal">
                    分块
                  </th>
                  <th className="border-b border-[var(--ui-border)] py-3 font-normal">
                    入库时间
                  </th>
                  {more ? (
                    <>
                      <th className="border-b border-[var(--ui-border)] py-3 font-normal">
                        字符
                      </th>
                      <th className="border-b border-[var(--ui-border)] py-3 font-normal">
                        页数
                      </th>
                      <th className="border-b border-[var(--ui-border)] py-3 font-normal">
                        OCR
                      </th>
                      <th className="border-b border-[var(--ui-border)] py-3 font-normal">
                        向量化
                      </th>
                      <th className="border-b border-[var(--ui-border)] py-3 font-normal">
                        写入
                      </th>
                      <th className="border-b border-[var(--ui-border)] py-3 font-normal">
                        用量
                      </th>
                    </>
                  ) : null}
                  <th className="sticky right-0 z-10 border-b border-l border-[var(--ui-border)] bg-[var(--ui-surface-card)] px-4 py-3 font-normal">
                    删除
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map(source => {
                  const mismatch = source.id === 'react';
                  return (
                    <tr
                      key={source.id}
                      title={mismatch ? mismatchReason : undefined}
                    >
                      <td className="border-b border-[var(--ui-border)] px-4 py-3">
                        <input
                          type="checkbox"
                          aria-label={source.name}
                          disabled={mismatch}
                          checked={selected.includes(source.id)}
                          onChange={() =>
                            setSelected(value =>
                              value.includes(source.id)
                                ? value.filter(id => id !== source.id)
                                : [...value, source.id]
                            )
                          }
                        />
                      </td>
                      <td className="border-b border-[var(--ui-border)] py-3">
                        <div className="flex items-center gap-2">
                          <FileText
                            size={16}
                            className="shrink-0 text-[var(--ui-text-secondary)]"
                          />
                          <div>
                            <div className="flex items-center gap-1 font-medium">
                              {editing === source.id ? (
                                <input
                                  aria-label="资料名称"
                                  value={nameDraft}
                                  onChange={event =>
                                    setNameDraft(event.target.value)
                                  }
                                  onKeyDown={event => {
                                    if (event.key === 'Enter') {
                                      setRows(value =>
                                        value.map(row =>
                                          row.id === source.id &&
                                          nameDraft.trim()
                                            ? { ...row, name: nameDraft.trim() }
                                            : row
                                        )
                                      );
                                      setEditing(null);
                                    }
                                    if (event.key === 'Escape')
                                      setEditing(null);
                                  }}
                                  className="ui-field w-36 rounded border border-[var(--ui-input-border)] bg-[var(--ui-surface-input)] px-1.5 py-1"
                                />
                              ) : (
                                <>
                                  <span>{source.name}</span>
                                  <button
                                    type="button"
                                    aria-label={`编辑 ${source.name}名称`}
                                    onClick={() => {
                                      setNameDraft(source.name);
                                      setEditing(source.id);
                                    }}
                                    className="rounded p-1 text-[var(--ui-text-subtle)] hover:text-[var(--ui-text-primary)]"
                                  >
                                    <Pencil size={12} />
                                  </button>
                                </>
                              )}
                            </div>
                            <div className="mt-1 text-[var(--ui-text-subtle)]">
                              {source.file}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="border-b border-[var(--ui-border)] py-3 pr-4">
                        <span
                          className={`inline-flex max-w-full items-center gap-1.5 rounded-md border px-2 py-1 ${mismatch ? 'border-[var(--ui-status-warning-border)] bg-[var(--ui-status-warning-surface)] text-[var(--ui-status-warning)]' : 'border-[var(--ui-border)] bg-[var(--ui-surface-raised)] text-[var(--ui-text-secondary)]'}`}
                        >
                          <span className="font-medium">{source.provider}</span>
                          <span className="opacity-50">/</span>
                          <span>{source.model}</span>
                        </span>
                      </td>
                      <td className="border-b border-[var(--ui-border)] py-3 tabular-nums">
                        {source.chunks}
                      </td>
                      <td className="border-b border-[var(--ui-border)] py-3 text-[var(--ui-text-secondary)]">
                        {source.date}
                      </td>
                      {more ? (
                        <>
                          <td className="border-b border-[var(--ui-border)] py-3 tabular-nums">
                            {source.characters}
                          </td>
                          <td className="border-b border-[var(--ui-border)] py-3">
                            {source.pages}
                          </td>
                          <td className="border-b border-[var(--ui-border)] py-3">
                            {source.ocr}
                          </td>
                          <td className="border-b border-[var(--ui-border)] py-3">
                            {source.embedding}
                          </td>
                          <td className="border-b border-[var(--ui-border)] py-3">
                            {source.writing}
                          </td>
                          <td className="border-b border-[var(--ui-border)] py-3">
                            {source.usage}
                          </td>
                        </>
                      ) : null}
                      <td className="sticky right-0 z-10 border-b border-l border-[var(--ui-border)] bg-[var(--ui-surface-card)] px-4 py-3">
                        <button
                          type="button"
                          aria-label={`删除 ${source.name}`}
                          style={{ color: 'var(--ui-status-error)' }}
                          onClick={() => setDeleting(source.id)}
                          className="rounded p-1.5 text-[color:var(--destructive)] hover:bg-[var(--ui-surface-raised)]"
                        >
                          <Trash2 size={15} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
        <section className="space-y-3">
          <div>
            <h2 className="text-sm font-semibold">导入资料</h2>
            <p className="mt-1 text-xs text-[var(--ui-text-secondary)]">
              添加文件后自动解析，确认后开始入库。
            </p>
          </div>
          <button
            type="button"
            className="flex w-full flex-col items-center gap-2 rounded-lg border border-dashed border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-4 py-6 text-xs text-[var(--ui-text-secondary)]"
          >
            <UploadCloud size={20} />
            <span className="text-sm text-[var(--ui-text-primary)]">
              将文件拖到这里，或{' '}
              <span className="text-[var(--ui-action)]">选择文件</span>
            </span>
            <span>支持 PDF、DOCX、TXT、Markdown 和图片</span>
          </button>
          <div className="flex items-center justify-between text-xs text-[var(--ui-text-secondary)]">
            <span>待入库 · 2 份文件</span>
            <span>已就绪 1 份</span>
          </div>
          <div className="divide-y divide-[var(--ui-border)] rounded-lg border border-[var(--ui-border)] bg-[var(--ui-surface-card)] px-4">
            <div className="space-y-3 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <FileText size={18} />
                <span className="text-sm font-medium">C++面试问答.md</span>
                <span className="inline-flex items-center gap-1 rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-1.5 py-0.5 text-xs text-[var(--ui-text-secondary)]">
                  <Check size={12} /> 已就绪
                </span>
                <span className="rounded-md bg-[var(--ui-surface-raised)] px-1.5 py-0.5 text-xs text-[var(--ui-text-subtle)]">
                  40,754 字符
                </span>
                <button
                  type="button"
                  aria-label="全屏编辑正文"
                  onClick={() => {
                    setBodyDraft(body);
                    setFullEditor(true);
                  }}
                  className="ml-auto rounded p-1.5 text-[var(--ui-text-secondary)] hover:bg-[var(--ui-surface-raised)]"
                >
                  <Maximize2 size={15} />
                </button>
              </div>
              <textarea
                aria-label="C++面试问答正文"
                value={body}
                onChange={event => setBody(event.target.value)}
                className="ui-field h-28 w-full resize-y rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] p-3 text-xs leading-6 text-[var(--ui-text-primary)]"
              />
            </div>
            <div className="space-y-2 py-3">
              <div className="flex items-center gap-3">
                <FileText size={18} />
                <div className="flex-1">
                  <div className="text-sm font-medium">项目经验.pdf</div>
                  <div className="mt-1 text-xs text-[var(--ui-text-secondary)]">
                    正在识别 · 8 / 24 页
                  </div>
                </div>
                <button
                  type="button"
                  className="rounded border border-[var(--ui-border)] px-2 py-1 text-xs"
                >
                  暂停
                </button>
                <button
                  type="button"
                  className="rounded border border-[var(--ui-border)] px-2 py-1 text-xs"
                >
                  移除
                </button>
              </div>
              <div className="h-1 overflow-hidden rounded-full bg-[var(--ui-surface-raised)]">
                <div className="h-full w-1/3 rounded-full bg-[var(--ui-action)]" />
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-3">
            <span className="text-xs text-[var(--ui-text-secondary)]">
              入库使用{' '}
              <span className="rounded-md border border-[var(--ui-border)] bg-[var(--ui-surface-raised)] px-2 py-1">
                Ollama / embeddinggemma:latest · BYOK
              </span>
            </span>
            <button
              type="button"
              className="rounded-md bg-[var(--ui-action)] px-3 py-2 text-xs font-medium text-[var(--ui-action-foreground)]"
            >
              导入已就绪文件
            </button>
          </div>
          <p className="text-right text-xs text-[var(--ui-text-subtle)]">
            正文将发送至所选服务，可能产生费用。
          </p>
        </section>
      </div>
      {removeTarget ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="删除知识资料"
            className="w-full max-w-sm space-y-4 rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-card)] p-5 shadow-xl"
          >
            <h3 className="text-sm font-semibold">删除知识资料？</h3>
            <p className="text-xs leading-6 text-[var(--ui-text-secondary)]">
              “{removeTarget.name}
              ”及其向量将被删除，无法恢复。重新导入需要重新向量化，根据所选模型可能产生费用。
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleting(null)}
                className="rounded-md border border-[var(--ui-border)] px-3 py-1.5 text-xs"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => {
                  setRows(value => value.filter(item => item.id !== deleting));
                  setDeleting(null);
                }}
                style={{
                  backgroundColor: 'var(--ui-status-error)',
                  color: 'var(--destructive-foreground)',
                }}
                className="rounded-md bg-[var(--destructive)] px-3 py-1.5 text-xs text-[var(--destructive-foreground)]"
              >
                确认删除
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {fullEditor ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="编辑正文"
            style={{ height: 'min(720px, 90vh)' }}
            className="flex w-full max-w-4xl flex-col rounded-xl border border-[var(--ui-border)] bg-[var(--ui-surface-card)] shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-[var(--ui-border)] px-5 py-4">
              <div>
                <h3 className="text-sm font-semibold">编辑正文</h3>
                <p className="mt-1 text-xs text-[var(--ui-text-secondary)]">
                  C++面试问答.md · 保存后重新分析文档结构
                </p>
              </div>
              <button
                type="button"
                aria-label="关闭编辑"
                onClick={() => setFullEditor(false)}
                className="rounded p-2 text-[var(--ui-text-secondary)]"
              >
                <X size={16} />
              </button>
            </div>
            <KnowledgeRichEditor
              value={bodyDraft}
              onSave={value => {
                setBody(value);
                setFullEditor(false);
              }}
              onCancel={() => setFullEditor(false)}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
};
