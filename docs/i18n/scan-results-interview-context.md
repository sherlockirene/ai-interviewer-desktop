# Interview Context Panel - Hardcoded Chinese Strings Scan Results

**Scan Date:** 2026-03-28
**Task:** Task 1.1: Scan and Document All Hardcoded Strings
**Files Scanned:** 10+ files in `src/renderer/features/interview/ui/interviewContext/`

## Summary

| File | String Count | Status |
|------|-------------|--------|
| InterviewContextPanelDisabled.tsx | 2 | Hardcoded |
| CompactSummaryView.tsx | 2 | Hardcoded |
| ResumeContextCard.tsx | 13 | Hardcoded |
| JobContextCard.tsx | 13 | Hardcoded |
| ResumeUploader.tsx | 13 | Hardcoded |
| JobDescriptionInput.tsx | 11 | Hardcoded |
| ResumeInfoCard.tsx | 3 | Hardcoded |
| JobInfoCard.tsx | 3 | Hardcoded |
| StatusBadge.tsx | 5 | Hardcoded |
| InterviewContextPanel.text.ts | 11 | Already centralized |
| InterviewContextPanel.tsx | 8 | Hardcoded |
| InterviewContextPanelCollapsed.tsx | 8 | Hardcoded |
| InterviewContextPanelInputs.tsx | 2 | Hardcoded |
| StructuredResumeView.tsx | 2 | Hardcoded |
| StructuredJobView.tsx | 2 | Hardcoded |
| **Total** | **98** | |

---

## Detailed Breakdown by File

### 1. InterviewContextPanelDisabled.tsx
**Line 37:** `面试上下文已禁用`
**Line 39:** `请在设置中启用此功能以使用智能上下文提取`

### 2. CompactSummaryView.tsx
**Line 161:** `收起内容`
**Line 161:** `展开更多`

### 3. ResumeContextCard.tsx
**Line 37:** Default parameter `label = 'thinking'` (not Chinese, but UI text)
**Line 53:** `${label}...` - thinking label
**Line 261:** `简历要点`
**Line 267:** `停止提取`
**Line 278:** `重新上传`
**Line 285:** `编辑上下文`
**Line 297:** `保存修改`
**Line 305:** `取消编辑`
**Line 321:** `暂无简历结构化内容`
**Line 370:** `候选人简历`
**Line 373:** `取消`
**Line 397:** `停止提取`
**Line 397:** `提取简历关键信息`
**Line 400-416:** `简历提取中` (multiple occurrences)
**Line 461:** `等待响应...`
**Line 484:** `暂无简历信息`

### 4. JobContextCard.tsx
**Line 37:** Default parameter `label = 'thinking'` (not Chinese, but UI text)
**Line 53:** `${label}...` - thinking label
**Line 261:** `岗位要求`
**Line 267:** `停止提取`
**Line 278:** `重新上传`
**Line 285:** `编辑上下文`
**Line 297:** `保存修改`
**Line 305:** `取消编辑`
**Line 320:** `暂无岗位结构化内容`
**Line 369:** `岗位描述`
**Line 372:** `取消`
**Line 396:** `停止提取`
**Line 396:** `提取岗位关键信息`
**Line 399-415:** `岗位提取中` (multiple occurrences)
**Line 460:** `等待响应...`
**Line 483:** `暂无岗位信息`

### 5. ResumeUploader.tsx
**Line 135:** `上传简历`
**Line 141:** `已禁用`
**Line 142:** `请在设置中启用此功能`
**Line 154:** `候选人简历`
**Line 159:** `已上传`
**Line 169:** `简历内容已提供`
**Line 174:** `清除`
**Line 192:** `上传简历`
**Line 199:** `正在解析简历...`
**Line 209:** `上传简历`
**Line 259:** `拖拽文件到此处，或`
**Line 259:** `点击上传`
**Line 262:** `支持 PDF、Word、TXT 格式`
**Line 270:** `或粘贴文本`
**Line 279:** `在此处粘贴简历内容...`

### 6. JobDescriptionInput.tsx
**Line 135:** `岗位描述`
**Line 141:** `已禁用`
**Line 142:** `请在设置中启用此功能`
**Line 154:** `岗位描述`
**Line 159:** `已上传`
**Line 169:** `岗位描述已提供`
**Line 174:** `清除`
**Line 192:** `岗位描述`
**Line 199:** `正在解析岗位描述...`
**Line 209:** `岗位描述`
**Line 259:** `拖拽文件到此处，或`
**Line 259:** `点击上传`
**Line 262:** `支持 PDF、Word、TXT 格式`
**Line 270:** `或粘贴文本`
**Line 279:** `在此处粘贴岗位描述内容...`

### 7. ResumeInfoCard.tsx
**Line 147:** `简历信息`
**Line 149:** `暂无简历信息`
**Line 181:** `核心信息`
**Line 194:** `其他信息`

### 8. JobInfoCard.tsx
**Line 141:** `岗位信息`
**Line 143:** `暂无岗位信息`
**Line 175:** `核心信息`
**Line 188:** `其他信息`

### 9. StatusBadge.tsx
**Line 16:** `简历` (in typeConfig)
**Line 21:** `岗位` (in typeConfig)
**Line 27:** `已提取`
**Line 28:** `待提取`
**Line 29:** `未上传`
**Line 30:** `提取失败`

### 10. InterviewContextPanel.text.ts (Already centralized - GOOD)
This file already has centralized Chinese strings:
- `titleLabel: '面试标题'`
- `titlePlaceholder: '输入面试标题...'`
- `exportLabel: 'Export'` (English - needs fix)
- `endInterviewLabel: 'End Interview'` (English - needs fix)
- `panelTitle: '面试上下文'`
- `resumePrefix: '简历'`
- `jobPrefix: '岗位'`
- `stateLabels.extracted: '已提取'`
- `stateLabels.notExtracted: '未提取'`
- `stateLabels.extractFailed: '提取失败'`

### 11. InterviewContextPanel.tsx
**Line 232-249:** Status labels:
- `提取失败`
- `已提取`
- `未提取`
**Line 377:** `停止提取`
**Line 377:** `提取简历关键信息`
**Line 387:** `停止提取`
**Line 387:** `提取岗位关键信息`

### 12. InterviewContextPanelCollapsed.tsx
**Line 40:** Type definition: `prefix: '简历' | '岗位'`
**Line 46:** `提取中`
**Line 49:** `提取失败`
**Line 52:** `已提取`
**Line 54:** `待提取`
**Line 54:** `未提取`
**Line 66:** `简历`
**Line 72:** `岗位`
**Line 107:** `未命名面试`

### 13. InterviewContextPanelInputs.tsx
**Line 161:** `候选人简历`
**Line 192:** `岗位描述`

### 14. StructuredResumeView.tsx
**Line 50:** `thinking...` (English - should be noted)
**Line 141:** `暂无简历信息`

### 15. StructuredJobView.tsx
**Line 50:** `thinking...` (English - should be noted)
**Line 141:** `暂无岗位信息`

---

## Recommendations for i18n Keys

Based on the scan, here are the proposed i18n key categories:

### interviewContext.disabled
- `interviewContext.disabled.title`
- `interviewContext.disabled.description`

### interviewContext.resume
- `interviewContext.resume.upload`
- `interviewContext.resume.title`
- `interviewContext.resume.keyPoints`
- `interviewContext.resume.extraction.stop`
- `interviewContext.resume.extraction.extract`
- `interviewContext.resume.extraction.extracting`
- `interviewContext.resume.status.uploaded`
- `interviewContext.resume.status.contentProvided`
- `interviewContext.resume.status.parsing`
- `interviewContext.resume.status.noInfo`
- `interviewContext.resume.edit.rawEdit`
- `interviewContext.resume.edit.structuredEdit`
- `interviewContext.resume.edit.save`
- `interviewContext.resume.edit.cancel`
- `interviewContext.resume.edit.reupload`

### interviewContext.job
- `interviewContext.job.description`
- `interviewContext.job.requirements`
- `interviewContext.job.extraction.stop`
- `interviewContext.job.extraction.extract`
- `interviewContext.job.extraction.extracting`
- `interviewContext.job.status.uploaded`
- `interviewContext.job.status.contentProvided`
- `interviewContext.job.status.parsing`
- `interviewContext.job.status.noInfo`
- `interviewContext.job.edit.rawEdit`
- `interviewContext.job.edit.structuredEdit`
- `interviewContext.job.edit.save`
- `interviewContext.job.edit.cancel`
- `interviewContext.job.edit.reupload`

### interviewContext.common
- `interviewContext.common.waiting`
- `interviewContext.common.dragOrClick`
- `interviewContext.common.clickUpload`
- `interviewContext.common.supportedFormats`
- `interviewContext.common.orPasteText`
- `interviewContext.common.clear`
- `interviewContext.common.disabled`
- `interviewContext.common.enableInSettings`
- `interviewContext.common.expandMore`
- `interviewContext.common.collapse`
- `interviewContext.common.coreInfo`
- `interviewContext.common.otherInfo`
- `interviewContext.common.thinking`

### interviewContext.status
- `interviewContext.status.extracted`
- `interviewContext.status.pending`
- `interviewContext.status.notUploaded`
- `interviewContext.status.error`
- `interviewContext.status.extracting`

### interviewContext.session
- `interviewContext.session.title`
- `interviewContext.session.titlePlaceholder`
- `interviewContext.session.unnamed`
- `interviewContext.session.export`
- `interviewContext.session.end`

---

## Files Affected (Priority Order)

1. **High Priority** (Core UI components):
   - `InterviewContextPanel.tsx`
   - `InterviewContextPanelCollapsed.tsx`
   - `ResumeContextCard.tsx`
   - `JobContextCard.tsx`

2. **Medium Priority** (Input components):
   - `ResumeUploader.tsx`
   - `JobDescriptionInput.tsx`

3. **Low Priority** (Display components):
   - `ResumeInfoCard.tsx`
   - `JobInfoCard.tsx`
   - `StructuredResumeView.tsx`
   - `StructuredJobView.tsx`
   - `StatusBadge.tsx`
   - `CompactSummaryView.tsx`
   - `InterviewContextPanelDisabled.tsx`
   - `InterviewContextPanelInputs.tsx`

---

## Next Steps

1. Create `interviewText.ts` helper with all the i18n keys
2. Update `InterviewContextPanel.text.ts` to include all missing strings
3. Update each component to use the text helper
4. Run typecheck and tests to verify
