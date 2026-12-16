# i18n Completion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use @superpowers:subagent-driven-development (recommended) or @superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eliminate all hardcoded Chinese strings from the codebase and ensure complete i18n coverage for both Chinese (zh-CN) and English (en) languages.

**Architecture:** Use the existing `createI18nTextProxy` pattern (as seen in `settingsPageText.ts`) to create feature-specific text helpers. Each feature module gets a `text/` subdirectory with a fallback object and proxy. Translation keys follow a nested structure organized by page/component.

**Tech Stack:** React, TypeScript, i18next, react-i18next, Tailwind CSS

---

## File Structure Overview

**Translation Files (Existing):**
- `src/locales/zh-CN/{common,settings,auth,interview}.json`
- `src/locales/en/{common,settings,auth,interview}.json`

**i18n Infrastructure (Existing):**
- `src/i18n/index.ts` - i18next initialization
- `src/i18n/resources.ts` - resource imports
- `src/i18n/proxyText.ts` - `createI18nTextProxy` helper

**New Files to Create:**
- `src/renderer/features/interview/text/interviewText.ts` - Interview feature text helper
- `src/renderer/features/interview/text/interviewText.test.ts` - Unit tests

**Files to Modify:**
- `src/locales/zh-CN/interview.json` - Add missing keys
- `src/locales/en/interview.json` - Add missing keys
- `src/renderer/features/interview/ui/interviewContext/InterviewContextPanel.text.ts` - Convert to proxy pattern
- Various `.tsx` files with hardcoded strings (listed per task)

---

## Phase 1: Interview Context Panel i18n

**Dependencies:** None - can start immediately
**Blocked By:** None

### Task 1.1: Scan and Document All Hardcoded Strings

**Purpose:** Comprehensive scan of interview context panel files to identify all hardcoded Chinese strings

**Files to Scan:**
- `src/renderer/features/interview/ui/interviewContext/InterviewContextPanelDisabled.tsx`
- `src/renderer/features/interview/ui/interviewContext/CompactSummaryView.tsx`
- `src/renderer/features/interview/ui/interviewContext/ResumeContextCard.tsx`
- `src/renderer/features/interview/ui/interviewContext/JobContextCard.tsx`
- `src/renderer/features/interview/ui/interviewContext/ResumeUploader.tsx`
- `src/renderer/features/interview/ui/interviewContext/JobDescriptionInput.tsx`
- `src/renderer/features/interview/ui/interviewContext/ResumeInfoCard.tsx`
- `src/renderer/features/interview/ui/interviewContext/JobInfoCard.tsx`
- `src/renderer/features/interview/ui/interviewContext/StatusBadge.tsx`
- `src/renderer/features/interview/ui/interviewContext/InterviewContextPanel.text.ts`

- [ ] **Step 1: Run grep to find all Chinese strings in interviewContext**

```bash
cd /Users/developer/Code/interviewer_workspace/ai-interviewer
grep -r "[\u4e00-\u9fa5]" src/renderer/features/interview/ui/interviewContext/ --include="*.tsx" --include="*.ts" 2>/dev/null | grep -v "__test__" | grep -v "__storybooks__" | grep -v ".json" | head -100
```

**Expected Output:** List of files with hardcoded Chinese strings

- [ ] **Step 2: Document all strings found**

Document in comments below the checklist:
- InterviewContextPanelDisabled.tsx: "面试上下文已禁用", "请在设置中启用此功能以使用智能上下文提取"
- CompactSummaryView.tsx: "收起内容", "展开更多"
- ResumeContextCard.tsx: "简历要点", "停止提取", "重新上传", "编辑上下文", "保存修改", "取消编辑", "取消", "候选人简历", "暂无简历结构化内容", "提取简历关键信息", "简历提取中", "等待响应...", "暂无简历信息"
- JobContextCard.tsx: "岗位要求" (similar pattern to ResumeContextCard)
- ResumeUploader.tsx: "上传简历", "已禁用", "请在设置中启用此功能", "候选人简历", "已上传", "简历内容已提供", "清除", "正在解析简历...", "拖拽文件到此处，或点击上传", "支持 PDF、Word、TXT 格式", "或粘贴文本", "在此处粘贴简历内容..."
- JobDescriptionInput.tsx: Similar upload/paste strings for job
- ResumeInfoCard.tsx: "简历信息", "暂无简历信息"
- JobInfoCard.tsx: Similar strings for job
- StatusBadge.tsx: "简历", "岗位", "已提取", "待提取", "未上传", "提取失败"
- InterviewContextPanel.text.ts: "面试标题", "输入面试标题...", "面试上下文", "简历", "岗位", "已提取", "未提取", "提取失败"

- [ ] **Step 3: Commit scan results**

```bash
git add docs/refactor/plans/2026-03-28-i18n-completion.md
git commit -m "docs(i18n): document all hardcoded Chinese strings in interview context"
```

---

### Task 1.2: Create interviewText.ts Helper

**Purpose:** Create the main text helper for interview feature using proxy pattern

**Dependencies:** Task 1.1 (must know all strings to include)

**Files:**
- Create: `src/renderer/features/interview/text/interviewText.ts`
- Create: `src/renderer/features/interview/text/interviewText.test.ts`
- Modify: `src/locales/zh-CN/interview.json`
- Modify: `src/locales/en/interview.json`

- [ ] **Step 1: Add new translation keys to zh-CN/interview.json**

Add the following structure to `src/locales/zh-CN/interview.json` (merge with existing content):

```json
{
  "contextPanel": {
    "disabled": {
      "title": "面试上下文已禁用",
      "description": "请在设置中启用此功能以使用智能上下文提取"
    },
    "expand": "展开更多",
    "collapse": "收起内容",
    "title": "面试上下文",
    "input": {
      "titleLabel": "面试标题",
      "titlePlaceholder": "输入面试标题..."
    },
    "status": {
      "resume": "简历",
      "job": "岗位",
      "extracted": "已提取",
      "notExtracted": "未提取",
      "extractFailed": "提取失败",
      "pending": "待提取",
      "notUploaded": "未上传"
    },
    "resume": {
      "title": "简历要点",
      "cardTitle": "简历信息",
      "uploadLabel": "候选人简历",
      "empty": "暂无简历信息",
      "emptyStructured": "暂无简历结构化内容",
      "actions": {
        "stop": "停止提取",
        "reupload": "重新上传",
        "edit": "编辑上下文",
        "save": "保存修改",
        "cancelEdit": "取消编辑",
        "cancel": "取消",
        "extract": "提取简历关键信息",
        "clear": "清除"
      },
      "status": {
        "extracting": "简历提取中",
        "waiting": "等待响应...",
        "parsing": "正在解析简历...",
        "uploaded": "已上传",
        "contentProvided": "简历内容已提供"
      },
      "uploader": {
        "title": "上传简历",
        "disabled": "已禁用",
        "disabledHint": "请在设置中启用此功能",
        "dropzone": "拖拽文件到此处，或",
        "clickUpload": "点击上传",
        "supportedFormats": "支持 PDF、Word、TXT 格式",
        "pasteLabel": "或粘贴文本",
        "pastePlaceholder": "在此处粘贴简历内容..."
      }
    },
    "job": {
      "title": "岗位要求",
      "cardTitle": "岗位信息",
      "uploadLabel": "岗位描述",
      "empty": "暂无岗位信息",
      "emptyStructured": "暂无岗位结构化内容",
      "actions": {
        "stop": "停止提取",
        "reupload": "重新上传",
        "edit": "编辑上下文",
        "save": "保存修改",
        "cancelEdit": "取消编辑",
        "cancel": "取消",
        "extract": "提取岗位关键信息",
        "clear": "清除"
      },
      "status": {
        "extracting": "岗位提取中",
        "waiting": "等待响应...",
        "parsing": "正在解析岗位...",
        "uploaded": "已上传",
        "contentProvided": "岗位内容已提供"
      },
      "uploader": {
        "title": "上传岗位",
        "disabled": "已禁用",
        "disabledHint": "请在设置中启用此功能",
        "dropzone": "拖拽文件到此处，或",
        "clickUpload": "点击上传",
        "supportedFormats": "支持 PDF、Word、TXT 格式",
        "pasteLabel": "或粘贴文本",
        "pastePlaceholder": "在此处粘贴岗位内容..."
      }
    }
  }
}
```

- [ ] **Step 2: Add English translations to en/interview.json**

Add to `src/locales/en/interview.json`:

```json
{
  "contextPanel": {
    "disabled": {
      "title": "Interview Context Disabled",
      "description": "Enable this feature in Settings to use intelligent context extraction."
    },
    "expand": "Show More",
    "collapse": "Show Less",
    "title": "Interview Context",
    "input": {
      "titleLabel": "Interview Title",
      "titlePlaceholder": "Enter interview title..."
    },
    "status": {
      "resume": "Resume",
      "job": "Job",
      "extracted": "Extracted",
      "notExtracted": "Not Extracted",
      "extractFailed": "Extraction Failed",
      "pending": "Pending",
      "notUploaded": "Not Uploaded"
    },
    "resume": {
      "title": "Resume Highlights",
      "cardTitle": "Resume Info",
      "uploadLabel": "Candidate Resume",
      "empty": "No resume information yet.",
      "emptyStructured": "No structured resume content yet.",
      "actions": {
        "stop": "Stop Extraction",
        "reupload": "Re-upload",
        "edit": "Edit Context",
        "save": "Save Changes",
        "cancelEdit": "Cancel Edit",
        "cancel": "Cancel",
        "extract": "Extract Resume Key Info",
        "clear": "Clear"
      },
      "status": {
        "extracting": "Extracting Resume...",
        "waiting": "Waiting for response...",
        "parsing": "Parsing resume...",
        "uploaded": "Uploaded",
        "contentProvided": "Resume content provided"
      },
      "uploader": {
        "title": "Upload Resume",
        "disabled": "Disabled",
        "disabledHint": "Enable this feature in Settings",
        "dropzone": "Drag files here or",
        "clickUpload": "click to upload",
        "supportedFormats": "Supports PDF, Word, TXT formats",
        "pasteLabel": "Or paste text",
        "pastePlaceholder": "Paste resume content here..."
      }
    },
    "job": {
      "title": "Job Requirements",
      "cardTitle": "Job Info",
      "uploadLabel": "Job Description",
      "empty": "No job information yet.",
      "emptyStructured": "No structured job content yet.",
      "actions": {
        "stop": "Stop Extraction",
        "reupload": "Re-upload",
        "edit": "Edit Context",
        "save": "Save Changes",
        "cancelEdit": "Cancel Edit",
        "cancel": "Cancel",
        "extract": "Extract Job Key Info",
        "clear": "Clear"
      },
      "status": {
        "extracting": "Extracting Job Info...",
        "waiting": "Waiting for response...",
        "parsing": "Parsing job description...",
        "uploaded": "Uploaded",
        "contentProvided": "Job content provided"
      },
      "uploader": {
        "title": "Upload Job",
        "disabled": "Disabled",
        "disabledHint": "Enable this feature in Settings",
        "dropzone": "Drag files here or",
        "clickUpload": "click to upload",
        "supportedFormats": "Supports PDF, Word, TXT formats",
        "pasteLabel": "Or paste text",
        "pastePlaceholder": "Paste job content here..."
      }
    }
  }
}
```

- [ ] **Step 3: Create text/ directory and interviewText.ts**

```typescript
// src/renderer/features/interview/text/interviewText.ts
import { createI18nTextProxy } from 'i18n/proxyText';

const INTERVIEW_TEXT_FALLBACK = {
  contextPanel: {
    disabled: {
      title: '面试上下文已禁用',
      description: '请在设置中启用此功能以使用智能上下文提取',
    },
    expand: '展开更多',
    collapse: '收起内容',
    title: '面试上下文',
    input: {
      titleLabel: '面试标题',
      titlePlaceholder: '输入面试标题...',
    },
    status: {
      resume: '简历',
      job: '岗位',
      extracted: '已提取',
      notExtracted: '未提取',
      extractFailed: '提取失败',
      pending: '待提取',
      notUploaded: '未上传',
    },
    resume: {
      title: '简历要点',
      cardTitle: '简历信息',
      uploadLabel: '候选人简历',
      empty: '暂无简历信息',
      emptyStructured: '暂无简历结构化内容',
      actions: {
        stop: '停止提取',
        reupload: '重新上传',
        edit: '编辑上下文',
        save: '保存修改',
        cancelEdit: '取消编辑',
        cancel: '取消',
        extract: '提取简历关键信息',
        clear: '清除',
      },
      status: {
        extracting: '简历提取中',
        waiting: '等待响应...',
        parsing: '正在解析简历...',
        uploaded: '已上传',
        contentProvided: '简历内容已提供',
      },
      uploader: {
        title: '上传简历',
        disabled: '已禁用',
        disabledHint: '请在设置中启用此功能',
        dropzone: '拖拽文件到此处，或',
        clickUpload: '点击上传',
        supportedFormats: '支持 PDF、Word、TXT 格式',
        pasteLabel: '或粘贴文本',
        pastePlaceholder: '在此处粘贴简历内容...',
      },
    },
    job: {
      title: '岗位要求',
      cardTitle: '岗位信息',
      uploadLabel: '岗位描述',
      empty: '暂无岗位信息',
      emptyStructured: '暂无岗位结构化内容',
      actions: {
        stop: '停止提取',
        reupload: '重新上传',
        edit: '编辑上下文',
        save: '保存修改',
        cancelEdit: '取消编辑',
        cancel: '取消',
        extract: '提取岗位关键信息',
        clear: '清除',
      },
      status: {
        extracting: '岗位提取中',
        waiting: '等待响应...',
        parsing: '正在解析岗位...',
        uploaded: '已上传',
        contentProvided: '岗位内容已提供',
      },
      uploader: {
        title: '上传岗位',
        disabled: '已禁用',
        disabledHint: '请在设置中启用此功能',
        dropzone: '拖拽文件到此处，或',
        clickUpload: '点击上传',
        supportedFormats: '支持 PDF、Word、TXT 格式',
        pasteLabel: '或粘贴文本',
        pastePlaceholder: '在此处粘贴岗位内容...',
      },
    },
  },
} as const;

export const INTERVIEW_TEXT = createI18nTextProxy(
  'interview',
  '',
  INTERVIEW_TEXT_FALLBACK
);
```

- [ ] **Step 4: Write unit test for interviewText.ts**

```typescript
// src/renderer/features/interview/text/interviewText.test.ts
import { describe, it, expect } from 'vitest';
import { INTERVIEW_TEXT } from './interviewText';

describe('INTERVIEW_TEXT', () => {
  it('should have contextPanel.disabled.title', () => {
    expect(INTERVIEW_TEXT.contextPanel.disabled.title).toBeDefined();
  });

  it('should have contextPanel.resume.title', () => {
    expect(INTERVIEW_TEXT.contextPanel.resume.title).toBeDefined();
  });

  it('should have contextPanel.job.title', () => {
    expect(INTERVIEW_TEXT.contextPanel.job.title).toBeDefined();
  });

  it('should have expand/collapse labels', () => {
    expect(INTERVIEW_TEXT.contextPanel.expand).toBeDefined();
    expect(INTERVIEW_TEXT.contextPanel.collapse).toBeDefined();
  });

  it('should have uploader strings', () => {
    expect(INTERVIEW_TEXT.contextPanel.resume.uploader.title).toBeDefined();
    expect(INTERVIEW_TEXT.contextPanel.job.uploader.title).toBeDefined();
  });

  it('should have status strings', () => {
    expect(INTERVIEW_TEXT.contextPanel.status.resume).toBeDefined();
    expect(INTERVIEW_TEXT.contextPanel.status.job).toBeDefined();
  });
});
```

- [ ] **Step 5: Run tests**

```bash
pnpm test src/renderer/features/interview/text/interviewText.test.ts
```
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add src/locales/*/interview.json src/renderer/features/interview/text/
git commit -m "feat(i18n): add interview context panel translations

- Add contextPanel section to interview namespace with comprehensive keys
- Create interviewText.ts helper with proxy pattern
- Add unit tests for interview text helper"
```

---

### Task 1.3: Update InterviewContextPanelDisabled.tsx

**Purpose:** Replace hardcoded strings with i18n
**Dependencies:** Task 1.2 (INTERVIEW_TEXT must exist)
**Blocked By:** Task 1.2

**Files:**
- Modify: `src/renderer/features/interview/ui/interviewContext/InterviewContextPanelDisabled.tsx`

- [ ] **Step 1: Import INTERVIEW_TEXT and update component**

```typescript
// Add import at top
import { INTERVIEW_TEXT } from '../../text/interviewText';

// Replace lines 37-40:
<h3 className="text-zinc-300 font-medium mb-2">
  {INTERVIEW_TEXT.contextPanel.disabled.title}
</h3>
<p className="text-zinc-500 text-sm">
  {INTERVIEW_TEXT.contextPanel.disabled.description}
</p>
```

- [ ] **Step 2: Run typecheck**

```bash
pnpm typecheck
```
Expected: No errors

- [ ] **Step 3: Commit**

```bash
git add src/renderer/features/interview/ui/interviewContext/InterviewContextPanelDisabled.tsx
git commit -m "refactor(i18n): use i18n for InterviewContextPanelDisabled"
```

---

### Task 1.4: Update CompactSummaryView.tsx

**Purpose:** Replace expand/collapse hardcoded strings
**Dependencies:** Task 1.2
**Blocked By:** Task 1.2

**Files:**
- Modify: `src/renderer/features/interview/ui/interviewContext/CompactSummaryView.tsx`

- [ ] **Step 1: Import and replace strings**

```typescript
import { INTERVIEW_TEXT } from '../../text/interviewText';

// Line ~161, replace:
{showStructuredDetails
  ? INTERVIEW_TEXT.contextPanel.collapse
  : INTERVIEW_TEXT.contextPanel.expand}
```

- [ ] **Step 2: Run typecheck**

```bash
pnpm typecheck
```

- [ ] **Step 3: Commit**

```bash
git add src/renderer/features/interview/ui/interviewContext/CompactSummaryView.tsx
git commit -m "refactor(i18n): use i18n for CompactSummaryView expand/collapse"
```

---

### Task 1.5: Update ResumeContextCard.tsx

**Purpose:** Replace all hardcoded Chinese strings in ResumeContextCard
**Dependencies:** Task 1.2
**Blocked By:** Task 1.2

**Files:**
- Modify: `src/renderer/features/interview/ui/interviewContext/ResumeContextCard.tsx`

- [ ] **Step 1: Add import**

```typescript
import { INTERVIEW_TEXT } from '../../text/interviewText';
```

- [ ] **Step 2: Replace all hardcoded strings**

Replace each hardcoded Chinese string:

| Line | From | To |
|------|------|-----|
| ~261 | "简历要点" | `INTERVIEW_TEXT.contextPanel.resume.title` |
| ~267 | "停止提取" (ariaLabel) | `INTERVIEW_TEXT.contextPanel.resume.actions.stop` |
| ~278 | "重新上传" (ariaLabel) | `INTERVIEW_TEXT.contextPanel.resume.actions.reupload` |
| ~285 | "编辑上下文" (ariaLabel) | `INTERVIEW_TEXT.contextPanel.resume.actions.edit` |
| ~298 | "保存修改" (ariaLabel) | `INTERVIEW_TEXT.contextPanel.resume.actions.save` |
| ~305 | "取消编辑" (ariaLabel) | `INTERVIEW_TEXT.contextPanel.resume.actions.cancelEdit` |
| ~373 | "取消" (ariaLabel) | `INTERVIEW_TEXT.contextPanel.resume.actions.cancel` |
| ~370 | "候选人简历" | `INTERVIEW_TEXT.contextPanel.resume.uploadLabel` |
| ~321 | "暂无简历结构化内容" | `INTERVIEW_TEXT.contextPanel.resume.emptyStructured` |
| ~397 | "提取简历关键信息" | `INTERVIEW_TEXT.contextPanel.resume.actions.extract` |
| ~397 | "停止提取" (button text) | `INTERVIEW_TEXT.contextPanel.resume.actions.stop` |
| ~401, ~416, ~434, ~450 | "简历提取中" | `INTERVIEW_TEXT.contextPanel.resume.status.extracting` |
| ~461 | "等待响应..." | `INTERVIEW_TEXT.contextPanel.resume.status.waiting` |
| ~484 | "暂无简历信息" | `INTERVIEW_TEXT.contextPanel.resume.empty` |

- [ ] **Step 3: Run typecheck**

```bash
pnpm typecheck
```

- [ ] **Step 4: Commit**

```bash
git add src/renderer/features/interview/ui/interviewContext/ResumeContextCard.tsx
git commit -m "refactor(i18n): use i18n for ResumeContextCard"
```

---

### Task 1.6: Update JobContextCard.tsx

**Purpose:** Replace all hardcoded Chinese strings in JobContextCard
**Dependencies:** Task 1.2, Task 1.5 (same pattern as ResumeContextCard)
**Blocked By:** Task 1.2

**Files:**
- Modify: `src/renderer/features/interview/ui/interviewContext/JobContextCard.tsx`

- [ ] **Step 1-4:** Mirror the same changes as ResumeContextCard but using `contextPanel.job.*` keys

Note: Title is "岗位要求" not "岗位要点"

---

### Task 1.7: Update ResumeUploader.tsx

**Purpose:** Replace all hardcoded Chinese strings in ResumeUploader
**Dependencies:** Task 1.2
**Blocked By:** Task 1.2

**Files:**
- Modify: `src/renderer/features/interview/ui/interviewContext/ResumeUploader.tsx`

- [ ] **Step 1: Import and replace strings**

Replace:
- Line ~135, ~192, ~210: "上传简历" → `INTERVIEW_TEXT.contextPanel.resume.uploader.title`
- Line ~141: "已禁用" → `INTERVIEW_TEXT.contextPanel.resume.uploader.disabled`
- Line ~142: "请在设置中启用此功能" → `INTERVIEW_TEXT.contextPanel.resume.uploader.disabledHint`
- Line ~154: "候选人简历" → `INTERVIEW_TEXT.contextPanel.resume.uploadLabel`
- Line ~159: "已上传" → `INTERVIEW_TEXT.contextPanel.resume.status.uploaded`
- Line ~169: "简历内容已提供" → `INTERVIEW_TEXT.contextPanel.resume.status.contentProvided`
- Line ~174: "清除" (title) → `INTERVIEW_TEXT.contextPanel.resume.actions.clear`
- Line ~199: "正在解析简历..." → `INTERVIEW_TEXT.contextPanel.resume.status.parsing`
- Line ~259: "拖拽文件到此处，或" → `INTERVIEW_TEXT.contextPanel.resume.uploader.dropzone`
- Line ~259: "点击上传" → `INTERVIEW_TEXT.contextPanel.resume.uploader.clickUpload`
- Line ~262: "支持 PDF、Word、TXT 格式" → `INTERVIEW_TEXT.contextPanel.resume.uploader.supportedFormats`
- Line ~270: "或粘贴文本" → `INTERVIEW_TEXT.contextPanel.resume.uploader.pasteLabel`
- Line ~279: "在此处粘贴简历内容..." → `INTERVIEW_TEXT.contextPanel.resume.uploader.pastePlaceholder`

- [ ] **Step 2: Run typecheck and commit**

```bash
pnpm typecheck
```

```bash
git add src/renderer/features/interview/ui/interviewContext/ResumeUploader.tsx
git commit -m "refactor(i18n): use i18n for ResumeUploader"
```

---

### Task 1.8: Update JobDescriptionInput.tsx

**Purpose:** Replace hardcoded Chinese strings in JobDescriptionInput
**Dependencies:** Task 1.2, Task 1.7
**Blocked By:** Task 1.2

**Files:**
- Modify: `src/renderer/features/interview/ui/interviewContext/JobDescriptionInput.tsx`

- [ ] **Step 1-2:** Similar to ResumeUploader but using `contextPanel.job.uploader.*` keys

---

### Task 1.9: Update ResumeInfoCard.tsx

**Purpose:** Replace hardcoded strings in ResumeInfoCard
**Dependencies:** Task 1.2
**Blocked By:** Task 1.2

**Files:**
- Modify: `src/renderer/features/interview/ui/interviewContext/ResumeInfoCard.tsx`

- [ ] **Step 1: Replace strings**

- Line ~147: "简历信息" → `INTERVIEW_TEXT.contextPanel.resume.cardTitle`
- Line ~149: "暂无简历信息" → `INTERVIEW_TEXT.contextPanel.resume.empty`

- [ ] **Step 2: Run typecheck and commit**

---

### Task 1.10: Update JobInfoCard.tsx

**Purpose:** Replace hardcoded strings in JobInfoCard
**Dependencies:** Task 1.2, Task 1.9
**Blocked By:** Task 1.2

**Files:**
- Modify: `src/renderer/features/interview/ui/interviewContext/JobInfoCard.tsx`

- [ ] **Step 1-2:** Similar to ResumeInfoCard but using `contextPanel.job.*` keys

---

### Task 1.11: Update StatusBadge.tsx

**Purpose:** Replace hardcoded strings in StatusBadge
**Dependencies:** Task 1.2
**Blocked By:** Task 1.2

**Files:**
- Modify: `src/renderer/features/interview/ui/interviewContext/StatusBadge.tsx`

- [ ] **Step 1: Replace strings**

- Line ~16: "简历" → `INTERVIEW_TEXT.contextPanel.status.resume`
- Line ~21: "岗位" → `INTERVIEW_TEXT.contextPanel.status.job`
- Line ~27-30 stateLabelMap: Update to use i18n keys
  - "已提取" → `INTERVIEW_TEXT.contextPanel.status.extracted`
  - "待提取" → `INTERVIEW_TEXT.contextPanel.status.pending`
  - "未上传" → `INTERVIEW_TEXT.contextPanel.status.notUploaded`
  - "提取失败" → `INTERVIEW_TEXT.contextPanel.status.extractFailed`

Note: This requires changing the component to use the i18n text at render time.

- [ ] **Step 2: Run typecheck and commit**

---

### Task 1.12: Update InterviewContextPanel.text.ts

**Purpose:** Convert existing text file to use proxy pattern or remove if redundant
**Dependencies:** Task 1.2
**Blocked By:** Task 1.2

**Files:**
- Modify: `src/renderer/features/interview/ui/interviewContext/InterviewContextPanel.text.ts`

- [ ] **Step 1: Update to use INTERVIEW_TEXT**

Replace the hardcoded Chinese strings to reference the new i18n structure:

```typescript
import { INTERVIEW_TEXT } from '../../text/interviewText';

export const defaultInterviewContextPanelText = {
  titleLabel: INTERVIEW_TEXT.contextPanel.input.titleLabel,
  titlePlaceholder: INTERVIEW_TEXT.contextPanel.input.titlePlaceholder,
  exportLabel: 'Export',  // Keep English - already i18n ready
  endInterviewLabel: 'End Interview',  // Keep English - already i18n ready
  panelTitle: INTERVIEW_TEXT.contextPanel.title,
  resumePrefix: INTERVIEW_TEXT.contextPanel.status.resume,
  jobPrefix: INTERVIEW_TEXT.contextPanel.status.job,
  stateLabels: {
    extracted: INTERVIEW_TEXT.contextPanel.status.extracted,
    notExtracted: INTERVIEW_TEXT.contextPanel.status.notExtracted,
    extractFailed: INTERVIEW_TEXT.contextPanel.status.extractFailed,
  },
};
```

- [ ] **Step 2: Run typecheck and commit**

---

## Phase 2: Settings Page Chinese Text

**Dependencies:** None
**Blocked By:** None

### Task 2.1: Fix settingsPageText.ts Hardcoded Chinese

**Purpose:** Extract hardcoded Chinese from settingsPageText.ts

**Files:**
- Modify: `src/renderer/features/settings/ui/SettingsPage/text/settingsPageText.ts`
- Modify: `src/locales/zh-CN/settings.json`
- Modify: `src/locales/en/settings.json`

**Issues Found:**
- Line 356-357: "启用面试上下文", "在回答中使用简历与岗位上下文提取能力。"
- Line 386-387: Same strings repeated in knowledgeBase section

- [ ] **Step 1: Check existing settings.json structure**

```bash
cat src/locales/zh-CN/settings.json | head -50
```

- [ ] **Step 2: Add keys to settings.json files**

Add to zh-CN/settings.json:
```json
{
  "interviewContext": {
    "title": "启用面试上下文",
    "description": "在回答中使用简历与岗位上下文提取能力。"
  }
}
```

Add to en/settings.json:
```json
{
  "interviewContext": {
    "title": "Enable Interview Context",
    "description": "Use resume and job context extraction capabilities in answers."
  }
}
```

- [ ] **Step 3: Update settingsPageText.ts to use i18n**

Change lines 356-358 from hardcoded Chinese to reference i18n keys.

- [ ] **Step 4: Run typecheck and tests**

```bash
pnpm typecheck
pnpm test src/renderer/features/settings/ui/SettingsPage/__test__/
```

- [ ] **Step 5: Commit**

```bash
git add src/locales/*/settings.json src/renderer/features/settings/ui/SettingsPage/text/settingsPageText.ts
git commit -m "fix(i18n): extract hardcoded Chinese from settingsPageText"
```

---

## Phase 3: Auth Module i18n

**Dependencies:** None
**Blocked By:** None

### Task 3.1: Scan Auth Components

**Purpose:** Find and fix hardcoded strings in auth module

**Files to Scan:**
- `src/renderer/features/auth/ui/AuthSessionPanel/**/*.tsx`
- `src/renderer/features/auth/ui/AuthSessionCard/**/*.tsx`

- [ ] **Step 1: Grep for hardcoded Chinese strings**

```bash
grep -r "[\u4e00-\u9fa5]" src/renderer/features/auth/ui/ --include="*.tsx" | grep -v "__test__" | grep -v "__storybooks__" | head -50
```

- [ ] **Step 2: Document findings**

If strings found:
1. Check if auth.json already has translations
2. Add missing keys to auth.json (both zh-CN and en)
3. Create authText.ts if needed
4. Replace strings in components

- [ ] **Step 3: Fix and commit**

---

## Phase 4: Common/Shared Components

**Dependencies:** None
**Blocked By:** None

### Task 4.1: Scan Shared UI Components

**Purpose:** Find hardcoded strings in shared components

**Files:**
- `src/renderer/shared/ui/**/*.tsx`

- [ ] **Step 1: Find hardcoded strings**

```bash
grep -r "[\u4e00-\u9fa5]" src/renderer/shared/ui/ --include="*.tsx" | grep -v "__test__" | grep -v "__storybooks__" | head -30
```

- [ ] **Step 2: Fix any findings**

---

## Phase 5: Final Verification

**Dependencies:** All previous tasks
**Blocked By:** Tasks 1.1-4.1

### Task 5.1: Comprehensive Hardcoded String Scan

**Purpose:** Final verification that no hardcoded Chinese remains

- [ ] **Step 1: Run comprehensive grep**

```bash
cd /Users/developer/Code/interviewer_workspace/ai-interviewer
grep -r "[\u4e00-\u9fa5]" src/renderer/ --include="*.tsx" --include="*.ts" 2>/dev/null | \
  grep -v "__test__" | \
  grep -v "__storybooks__" | \
  grep -v ".json" | \
  grep -v "node_modules" | \
  grep -v "text.ts" | \
  grep -v ".d.ts" | \
  head -50
```

Expected: Empty or only comments

- [ ] **Step 2: Document any remaining strings**

If any found, create follow-up tasks.

---

### Task 5.2: Language Switch Test

**Purpose:** Verify both languages work correctly

- [ ] **Step 1: Run full test suite**

```bash
pnpm test
```
Expected: All tests pass

- [ ] **Step 2: Run typecheck**

```bash
pnpm typecheck
```
Expected: No errors

- [ ] **Step 3: Run lint**

```bash
pnpm lint
```
Expected: No errors

- [ ] **Step 4: Commit final changes**

```bash
git add .
git commit -m "feat(i18n): complete i18n coverage for interview context panel

- Eliminate all hardcoded Chinese strings from interview context
- Add complete English translations
- Create interviewText.ts helper with proxy pattern
- Update settingsPageText.ts hardcoded strings
- All tests passing"
```

---

## Success Criteria

- [ ] No hardcoded Chinese strings in `.tsx` files (except test data, comments, and text helper fallbacks)
- [ ] All translation keys exist in both `zh-CN` and `en` JSON files
- [ ] `pnpm typecheck` passes
- [ ] `pnpm test` passes
- [ ] `pnpm lint` passes

---

## Notes

1. **Test Data:** Chinese strings in test files (e.g., "张三", "简历原文") are test data and can remain.

2. **Comments:** Chinese comments explaining code can remain - only UI-visible strings need i18n.

3. **Pattern Consistency:** Follow the existing `settingsPageText.ts` pattern using `createI18nTextProxy`.

4. **Existing File:** `InterviewContextPanel.text.ts` already exists but uses hardcoded Chinese. Convert it to use the new `INTERVIEW_TEXT` proxy.

5. **Grep Command:** The Unicode grep pattern `[\u4e00-\u9fa5]` works in most modern shells. If it fails, use `grep -P '[\x{4e00}-\x{9fa5}]'` (requires GNU grep).
