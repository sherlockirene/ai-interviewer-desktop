# AI Extraction Normalization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 修复AI提取链，使其能够正确处理嵌套JSON结构、平铺字符串字段，并修复reasoning模式下的token统计问题。

**Architecture:** 采用三层规范化管道（unwrap → parse → normalize），统一处理简历和岗位提取，删除冗余代码。

**Tech Stack:** TypeScript, Electron, React

---

## Task 1: Update smartNormalizer.ts with Complete Field Mappings

**Files:**
- Modify: `src/lib/ai/extraction/normalizers/smartNormalizer.ts`

**Context:**
当前smartNormalizer.ts已创建，但FIELD_NAME_MAPPING只包含约20个字段映射。根据spec文档，需要扩展到约90个字段映射（简历50个+岗位40个），并支持嵌套对象的子字段解析。

**Steps:**

- [ ] **Step 1: Read current smartNormalizer.ts**

```bash
# No command needed, read with Read tool
```

- [ ] **Step 2: Expand FIELD_NAME_MAPPING with all resume fields**

Add mappings for:
- Core fields: name, currentPosition, yearsOfExperience, coreSkills
- Profile fields: gender, dateOfBirth, age, nationality, maritalStatus, location, hometown
- Contact fields: phone, email, wechat, linkedin, github, blog
- Current status fields: jobStatus, noticePeriod, availability
- Education fields: education, highestDegree, schoolLevel, school, major, graduationYear
- Work experience fields: workExperience, companyName, workPosition, workDuration, workDepartment, responsibilities, achievements, currentCompany, companyScale
- Project fields: projectExperience, projectName, projectRole, projectDuration, projectDescription, projectTechnologies, projectAchievements
- Job intention fields: targetPosition, targetLocation, expectedSalary, targetIndustry, jobType
- Self evaluation fields: strengths, summary, careerGoals
- Professional fields: certifications, languages, patents, publications, awards

- [ ] **Step 3: Add job field mappings**

Add mappings for:
- Core fields: position, company, department, level, headcount, reportTo, subordinates
- Location fields: location, workMode, workHours, remotePolicy, startDate
- Compensation fields: salaryRange, salaryStructure, bonus, benefits, stockOption
- Requirements fields: experienceRequirement, degreeRequirement, schoolLevel, requiredSkills, hardRequirements, softRequirements
- Responsibilities fields: mainResponsibilities, dailyTasks, projectScope, teamCollaboration
- Business fields: businessDomain, productType, techStack, architecture, challenges
- Company fields: companySize, companyStage, companyIndustry, companyCulture, fundingInfo, companyWebsite
- Process fields: interviewProcess, interviewRounds, interviewTime, decisionTimeline
- Preference fields: preferredBackground, niceToHave, preferredTraits, urgencyLevel

- [ ] **Step 4: Add nested object field key parsing**

Update `parseKeyValueString` to support nested object field keys like "companyName", "workPosition" etc.

- [ ] **Step 5: Commit the changes**

```bash
git add src/lib/ai/extraction/normalizers/smartNormalizer.ts
git commit -m "feat: expand field mappings for resume and job extraction"
```

---

## Task 2: Integrate smartUnwrap into extractionPayloadParser.ts

**Files:**
- Modify: `src/lib/ai/extraction/extractionPayloadParser.ts`

**Context:**
Current `unwrapExtractionPayload` only handles single-level nesting. Need to integrate `smartUnwrap` for recursive unwrapping up to 5 levels deep.

**Steps:**

- [ ] **Step 1: Import smartUnwrap**

Add import:
```typescript
import { smartUnwrap } from './normalizers/smartNormalizer';
```

- [ ] **Step 2: Replace unwrap logic with smartUnwrap**

Replace the manual single-level unwrapping with smartUnwrap call:
```typescript
const unwrapExtractionPayload = (payload: unknown): Record<string, unknown> | null => {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return null;
  }

  // Use smartUnwrap for recursive unwrapping
  const unwrapped = smartUnwrap(payload);

  if (!unwrapped || typeof unwrapped !== 'object' || Array.isArray(unwrapped)) {
    return null;
  }

  const record = unwrapped as Record<string, unknown>;

  // If already has extraction data fields, return as-is
  if (record.extractedInfo || record.resume || record.job) {
    return record;
  }

  // Try nested string fields...
  // (keep existing logic for summary/explanation/keyPoints parsing)
};
```

- [ ] **Step 3: Run tests**

```bash
npm test -- --run src/lib/ai/extraction/__test__
```

Expected: All tests pass

- [ ] **Step 4: Commit**

```bash
git add src/lib/ai/extraction/extractionPayloadParser.ts
git commit -m "feat: integrate smartUnwrap for recursive extraction payload unwrapping"
```

---

## Task 3: Integrate smartNormalize into extractionInterpreterShared.ts

**Files:**
- Modify: `src/lib/ai/resultInterpreters/extractionInterpreterShared.ts`

**Context:**
Current normalization uses `adaptResumeToSchema`/`adaptJobToSchema` and `serializeObjectToString`. Replace with `smartNormalize` pipeline.

**Steps:**

- [ ] **Step 1: Import smartNormalize**

Add import:
```typescript
import { smartNormalize } from '../extraction/normalizers/smartNormalizer';
```

- [ ] **Step 2: Replace normalizeExtractedInfo function**

Replace the entire `normalizeExtractedInfo` function:
```typescript
const normalizeExtractedInfo = <TExtractedInfo extends ExtractedInfoRecord>(
  payload: Record<string, unknown>,
  target: ExtractionTarget
): TExtractedInfo => {
  const value = payload.extractedInfo;
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {} as TExtractedInfo;
  }

  // Use smartNormalize for complete normalization pipeline
  const rawInfo = value as Record<string, unknown>;
  const normalizedInfo = smartNormalize(rawInfo);

  // Convert to the expected output format (string | string[] values only)
  const extractedInfo = {} as TExtractedInfo;
  for (const [key, fieldValue] of Object.entries(normalizedInfo)) {
    if (typeof fieldValue === 'string') {
      extractedInfo[key as keyof TExtractedInfo] =
        fieldValue as TExtractedInfo[keyof TExtractedInfo];
    } else if (Array.isArray(fieldValue) && fieldValue.every(v => typeof v === 'string')) {
      // Deduplicate array values
      const uniqueValues = [...new Set(fieldValue)];
      extractedInfo[key as keyof TExtractedInfo] =
        uniqueValues as TExtractedInfo[keyof TExtractedInfo];
    } else if (Array.isArray(fieldValue)) {
      // Handle array of objects - serialize each to string using smartNormalize
      const stringValues = fieldValue
        .map(item => {
          if (typeof item === 'string') return item;
          if (typeof item === 'object' && item !== null) {
            const normalized = smartNormalize(item);
            // Convert normalized object to key: value | key2: value2 format
            return Object.entries(normalized)
              .map(([k, v]) => {
                if (typeof v === 'string') return `${k}: ${v}`;
                if (Array.isArray(v)) return `${k}: ${v.join(', ')}`;
                return `${k}: ${String(v)}`;
              })
              .join(' | ');
          }
          return String(item);
        })
        .filter(Boolean);
      if (stringValues.length > 0) {
        const uniqueValues = [...new Set(stringValues)];
        extractedInfo[key as keyof TExtractedInfo] =
          uniqueValues as TExtractedInfo[keyof TExtractedInfo];
      }
    }
  }

  return extractedInfo;
};
```

- [ ] **Step 3: Remove serializeObjectToString function**

Delete the `serializeObjectToString` function entirely (lines 14-41).

- [ ] **Step 4: Remove unused imports**

Remove imports:
```typescript
import { adaptResumeToSchema } from '../extraction/adapters/resumeAdapter';
import { adaptJobToSchema } from '../extraction/adapters/jobAdapter';
```

- [ ] **Step 5: Run tests**

```bash
npm test -- --run src/lib/ai/__test__/resultInterpreters.test.ts
```

Expected: All tests pass

- [ ] **Step 6: Commit**

```bash
git add src/lib/ai/resultInterpreters/extractionInterpreterShared.ts
git commit -m "refactor: use smartNormalize pipeline, remove redundant serialization"
```

---

## Task 4: Fix Token Usage in Extraction Debug

**Files:**
- Read: `src/renderer/features/interview/utils/extractionDebug.ts`
- Read: Relevant provider runner files to understand token collection

**Context:**
When AI returns reasoning/thinking content, token statistics are not being captured correctly. Need to investigate and fix.

**Steps:**

- [ ] **Step 1: Read extractionDebug.ts**

Understand current token collection mechanism.

- [ ] **Step 2: Find token collection in provider runners**

Search for where tokenUsage is populated:
```bash
grep -r "tokenUsage" src/lib/ai/providers/ --include="*.ts"
```

- [ ] **Step 3: Identify root cause**

Check if tokenUsage is:
1. Not being returned from provider
2. Not being passed through the pipeline
3. Being overwritten somewhere

- [ ] **Step 4: Fix token collection**

Ensure tokenUsage is collected and passed correctly in both reasoning and non-reasoning modes.

- [ ] **Step 5: Run tests**

```bash
npm test -- --run src/lib/ai/providers/__test__
```

- [ ] **Step 6: Commit**

```bash
git add <modified-files>
git commit -m "fix: correct token usage collection in reasoning mode"
```

---

## Task 5: Run Integration Tests

**Files:**
- Test: `src/lib/ai/extraction/__test__/ResumeExtractionService.test.ts`
- Test: `src/lib/ai/extraction/__test__/JobDescriptionExtractionService.test.ts`

**Steps:**

- [ ] **Step 1: Run resume extraction tests**

```bash
npm test -- --run src/lib/ai/extraction/__test__/ResumeExtractionService.test.ts
```

Expected: All tests pass

- [ ] **Step 2: Run job extraction tests**

```bash
npm test -- --run src/lib/ai/extraction/__test__/JobDescriptionExtractionService.test.ts
```

Expected: All tests pass

- [ ] **Step 3: Run all AI-related tests**

```bash
npm test -- --run src/lib/ai
```

Expected: All tests pass

- [ ] **Step 4: Commit (if any test fixes needed)**

```bash
git add <test-files>
git commit -m "test: update extraction tests for new normalization pipeline"
```

---

## Task 6: Manual Verification

**Files:**
- Test with: Real AI extraction with nested extractedInfo
- Test with: Real AI extraction with flat string fields

**Steps:**

- [ ] **Step 1: Start dev mode**

```bash
pnpm dev
```

- [ ] **Step 2: Test resume extraction with nested structure**

Use a resume that produces double-nested extractedInfo.
Check that extracted data is complete.

- [ ] **Step 3: Test resume extraction with flat strings**

Use a resume where AI returns "companyName: xxx | position: yyy" format.
Check that workExperience is parsed correctly.

- [ ] **Step 4: Test job extraction**

Verify job extraction also works with the new pipeline.

- [ ] **Step 5: Check debug files**

Verify debug files are written correctly to:
`~/Library/Application Support/ai-interviewer/debug/extraction/`

- [ ] **Step 6: Verify token display**

Check that token usage displays correctly in both reasoning and non-reasoning modes.

---

## Verification Checklist

- [ ] All field mappings present in FIELD_NAME_MAPPING
- [ ] smartUnwrap integrated into extractionPayloadParser.ts
- [ ] smartNormalize integrated into extractionInterpreterShared.ts
- [ ] serializeObjectToString function removed
- [ ] adaptResumeToSchema/adaptJobToSchema imports removed
- [ ] All existing tests pass
- [ ] Token usage displays correctly
- [ ] Manual verification complete
