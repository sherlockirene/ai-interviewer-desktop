# AI 提取结果解析与展示系统重构设计文档

**版本**: 1.0
**日期**: 2026-04-04
**作者**: Claude
**状态**: 待评审

---

## 1. 执行摘要

### 1.1 项目目标

构建一个**工业级的 AI 提取结果解析与展示系统**，解决当前系统面临的以下核心问题：

1. **JSON 解析不健壮**: AI 返回的数据格式多样（嵌套/扁平/损坏），现有解析器无法统一处理
2. **展示组件不通用**: 提取结果区和 AI 问答区使用不同的展示逻辑，无法复用
3. **技术债务累积**: 旧组件与新组件并存，维护成本高，存在二次漂移风险

### 1.2 核心成果

- **RobustJsonParser**: 三层解析引擎，自动修复格式错误、扁平化嵌套结构、验证 Schema
- **Primitive UI Library**: 纯展示原子组件库，Storybook 全覆盖，业务无关
- **Unified Display System**: 提取结果区和 AI 问答区共享同一套展示组件
- **Clean Architecture**: 彻底删除旧代码，无技术债务

### 1.3 成功标准

- [ ] 支持所有已知的 AI 返回格式变体（嵌套结构、扁平结构、损坏数据）
- [ ] 所有组件 Storybook 覆盖率 100%
- [ ] 所有旧组件标记为弃用并删除（2026-07-01 执行删除）
- [ ] Primitive UI 组件不包含任何业务逻辑（仅依赖 props，无 store/上下文依赖）

---

## 2. 问题分析

### 2.1 当前痛点

#### 痛点 1: JSON 解析脆弱

从调试文件分析，AI 返回的数据存在以下问题：

**格式 A - 嵌套结构**（主流）:
```json
{
  "extractedInfo": {
    "coreInfo": { "name": "张三", "position": "工程师" },
    "contactInfo": { "phone": "1234567890" }
  }
}
```

**格式 B - 扁平结构**:
```json
{
  "extractedInfo": {
    "name": "张三",
    "position": "工程师",
    "phone": "1234567890"
  }
}
```

**格式 C - 损坏数据**:
```json
{
  "extractedInfo": { "name": "张三" },
  "extractedInfo": { "position": "工程师" }  // 重复 key
}
```

**当前问题**:
- `smartNormalizer.ts` 只能处理简单包装器解包
- `resumeAdapter.ts` 期望扁平结构，遇到嵌套对象直接显示为 JSON 字符串
- 无统一的错误恢复机制

#### 痛点 2: 展示组件碎片化

| 区域 | 当前组件 | 问题 |
|-----|---------|------|
| 提取结果区 | `GroupedUniversalLayout` | 将嵌套对象显示为 JSON.stringify |
| 提取结果区 | `SmartChips`, `SmartList` | 与业务逻辑耦合，无法复用 |
| AI 问答区 | `AnswerAreaResult` | 硬编码列表渲染，无通用组件 |
| AI 问答区 | `MarkdownContent` | 仅问答区使用 |

**核心问题**: 两个区域使用完全不同的组件体系，无法共享布局逻辑。

#### 痛点 3: 技术债务

**已标记弃用但未删除**:
- `HeroLayout.tsx`, `TextLayout.tsx`, `CollapsibleLayout.tsx`
- `ListLayout.tsx`, `ChipsLayout.tsx`

**新旧并存**:
- `smartNormalizer.ts` (新) vs `interviewContextStructuredInfo.ts` (旧逻辑)
- `adaptResumeToSchema` (新) vs `buildStructuredFieldEntries` (旧)

**风险**: 开发者不知道该用哪个，导致代码漂移。

### 2.2 根本原因

1. **设计阶段缺乏统一规划**: 各组件独立开发，无共享层
2. **渐进式迁移未彻底**: 新组件上线，旧组件未删除
3. **Schema 与展示耦合**: `GroupedUniversalLayout` 直接依赖 SchemaConfig

---

## 3. 架构设计

### 3.1 整体架构

```
┌─────────────────────────────────────────────────────────────────────┐
│                        Presentation Layer                           │
│  ┌─────────────────────────────────────────────────────────────┐   │
│  │         Unified Display System (统一展示系统)                │   │
│  │  ┌──────────────────┐  ┌──────────────────┐                │   │
│  │  │ Extraction Result│  │   AI Answer Area │                │   │
│  │  │    (提取结果区)   │  │    (AI问答区)    │                │   │
│  │  └──────────────────┘  └──────────────────┘                │   │
│  │           │                       │                         │   │
│  │           └───────────┬───────────┘                         │   │
│  │                       ▼                                     │   │
│  │  ┌─────────────────────────────────────────────────────┐   │   │
│  │  │      Primitive UI Library (原子组件库)              │   │   │
│  │  │  Text | BulletList | ChipCloud | Timeline | ...    │   │   │
│  │  └─────────────────────────────────────────────────────┘   │   │
│  └─────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────────┐
│                        Parsing Layer                                │
│  ┌─────────────────────────────────────────────────────────────┐   │
│  │              RobustJsonParser (健壮解析器)                  │   │
│  │  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐        │   │
│  │  │   Sanitizer  │ │  Flattener   │ │  Validator   │        │   │
│  │  │   (修复层)    │ │  (扁平化层)  │ │  (验证层)    │        │   │
│  │  └──────────────┘ └──────────────┘ └──────────────┘        │   │
│  └─────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────┘
```

### 3.2 设计原则

#### 原则 1: 纯展示组件（Pure Presentation）

- **无业务逻辑**: 组件只负责展示，不处理数据转换
- **无状态管理**: 数据通过 props 传入，不依赖外部 store
- **可测试**: 纯函数组件，易于单元测试和 Storybook 展示

#### 原则 2: 声明式配置（Declarative Configuration）

- **配置驱动**: 通过配置对象定义字段映射和展示策略
- **可扩展**: 新增字段无需修改组件代码
- **类型安全**: TypeScript 类型约束配置

#### 原则 3: 彻底替换（Clean Replace）

- **标记弃用**: 所有旧组件添加 `@deprecated`
- **指定删除日期**: 从实施开始起 3 个月后（目标日期：2026-07-01）彻底删除
- **迁移指南**: 提供明确的迁移路径和代码示例

---

## 4. 详细设计

### 4.1 RobustJsonParser - 三层解析引擎

#### 4.1.1 Layer 1: InputSanitizer（输入修复层）

**职责**: 修复 AI 返回的 JSON 格式错误

**处理能力** (处理 AI 返回的**损坏/非标准 JSON**):
| 问题类型 | 处理方式 | 示例 (输入 → 输出) |
|---------|---------|------|
| 重复 Key | 智能合并 | 损坏输入 `{a:1, a:2}` → 修复后 `{a: [1, 2]}` |
| 非法字符 | 清理过滤 | BOM, 控制字符 |
| 引号缺失 | 自动补全 | `{key: "value"}` → `{"key": "value"}` |
| 尾随逗号 | 自动移除 | `[1, 2,]` → `[1, 2]` |
| 单引号 | 替换为双引号 | `{'key': 'value'}` → `{"key": "value"}` |

**接口设计**:
```typescript
interface SanitizeConfig {
  // 'merge': 合并为数组 (e.g., {a:1, a:2} → {a: [1, 2]})
  // 'first': 保留第一个值
  // 'last': 保留最后一个值
  mergeDuplicateKeys: 'merge' | 'first' | 'last';
  removeBom: boolean;
  fixQuotes: boolean;
  removeTrailingCommas: boolean;
}

class InputSanitizer {
  sanitize(input: unknown, config?: SanitizeConfig): SanitizedResult;
}
```

#### 4.1.2 Layer 2: StructureFlattener（结构扁平化层）

**职责**: 将嵌套对象扁平化为标准 Schema 格式

**映射配置**:
```typescript
const RESUME_NESTED_MAPPING: NestedFieldMapping = {
  // coreInfo 组字段映射
  coreInfo: {
    name: 'name',
    currentPosition: 'currentPosition',
    yearsOfExperience: 'yearsOfExperience',
    coreSkills: 'coreSkills',
  },
  // contactInfo 组字段映射
  contactInfo: {
    phone: 'phone',
    email: 'email',
    wechat: 'wechat',
    linkedin: 'linkedin',
    github: 'github',
  },
  // personalInfo 组字段映射
  personalInfo: {
    gender: 'gender',
    age: 'age',
    location: 'location',
    hometown: 'hometown',
    maritalStatus: 'maritalStatus',
  },
  // currentStatus 组字段映射
  currentStatus: {
    jobStatus: 'jobStatus',
    noticePeriod: 'noticePeriod',
    availability: 'availability',
  },
  // 递归处理未配置的嵌套对象
  _default: 'flatten',
};
```

**扁平化策略**:
1. **已知嵌套对象**: 按照映射配置扁平化
2. **未知嵌套对象**: 递归扁平化，前缀路径作为字段名
3. **数组保持**: 对象数组保持原样（education, workExperience）
4. **冲突解决**: 顶层字段优先于嵌套字段

**接口设计**:
```typescript
interface FlattenConfig {
  mapping: NestedFieldMapping;
  conflictResolution: 'topPriority' | 'nestedPriority' | 'merge';
  maxDepth: number;
}

class StructureFlattener {
  flatten(input: Record<string, unknown>, config: FlattenConfig): FlattenedResult;
}
```

#### 4.1.3 Layer 3: SchemaValidator（Schema 验证层）

**职责**: 验证字段类型，补全缺失字段

**验证规则**:
```typescript
const RESUME_SCHEMA_VALIDATION: SchemaValidationRules = {
  name: { type: 'string', required: false, default: '' },
  currentPosition: { type: 'string', required: false, default: '' },
  yearsOfExperience: { type: 'string', required: false, default: '' },
  coreSkills: { type: 'stringArray', required: false, default: [] },
  education: { type: 'objectArray', required: false, default: [] },
  workExperience: { type: 'objectArray', required: false, default: [] },
  // ... 其他字段
};
```

**验证行为**:
1. **类型检查**: 确保字段类型符合预期
2. **自动转换**: `string` → `number`, `null` → `default`
3. **缺失补全**: 使用默认值填充缺失字段
4. **错误隔离**: 单个字段验证失败不影响其他字段

**接口设计**:
```typescript
interface ValidationConfig {
  rules: SchemaValidationRules;
  strictMode: boolean;  // true: 类型错误时抛出; false: 尝试转换
}

class SchemaValidator {
  validate(input: Record<string, unknown>, config: ValidationConfig): ValidatedResult;
}
```

#### 4.1.4 整合层: RobustJsonParser

```typescript
class RobustJsonParser {
  private sanitizer = new InputSanitizer();
  private flattener = new StructureFlattener();
  private validator = new SchemaValidator();

  parse(input: unknown, config: ParserConfig): ParseResult {
    try {
      // Step 1: Sanitize
      const sanitized = this.sanitizer.sanitize(input, config.sanitize);

      // Step 2: Flatten
      const flattened = this.flattener.flatten(sanitized.data, config.flatten);

      // Step 3: Validate
      const validated = this.validator.validate(flattened.data, config.validation);

      return {
        success: true,
        data: validated.data,
        warnings: [...sanitized.warnings, ...flattened.warnings, ...validated.warnings],
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        partialData: this.extractPartialData(input),
      };
    }
  }
}
```

### 4.2 Primitive UI Library - 原子组件库

#### 4.2.1 组件清单

| 组件 | 职责 | Props |
|-----|------|-------|
| **Text** | 纯文本展示 | `content`, `variant`, `color`, `truncate` |
| **BulletList** | 列表展示 | `items`, `maxVisible`, `renderItem` |
| **ChipCloud** | 标签云 | `items`, `colorScheme`, `maxRows` |
| **Timeline** | 时间线 | `items`, `format` |
| **DataTable** | 数据表格 | `data`, `columns` |
| **CollapsiblePanel** | 可折叠面板 | `title`, `defaultOpen`, `children` |
| **FieldGroup** | 字段分组 | `title`, `fields`, `layout` |

#### 4.2.2 组件设计规范

**所有组件必须满足**:
1. **纯展示**: 无业务逻辑，无状态管理
2. **完全受控**: 所有状态通过 props 传入
3. **可组合**: 支持 children 和 render props
4. **样式隔离**: 使用 data-* 属性，避免 CSS 冲突

**Text 组件示例**:
```typescript
// Text.tsx
export interface TextProps {
  content: string;
  variant?: 'hero' | 'title' | 'subtitle' | 'body' | 'caption';
  color?: 'primary' | 'secondary' | 'muted' | 'accent';
  align?: 'left' | 'center' | 'right';
  truncate?: boolean;
  lines?: number;
  className?: string;
}

export const Text: React.FC<TextProps> = ({
  content,
  variant = 'body',
  color = 'primary',
  align = 'left',
  truncate = false,
  lines,
  className,
}) => {
  const classes = [
    getVariantClasses(variant),
    getColorClasses(color),
    getAlignClasses(align),
    truncate && lines ? `line-clamp-${lines}` : '',
    className,
  ].join(' ');

  return (
    <span className={classes} data-text-variant={variant}>
      {content}
    </span>
  );
};
```

**Text.stories.tsx 全覆盖**:
```typescript
export default {
  title: 'Primitives/Text',
  component: Text,
  parameters: {
    docs: {
      description: {
        component: '纯文本展示组件，支持多种变体和样式',
      },
    },
  },
};

// 变体展示
export const Variants = () => (
  <div className="space-y-4">
    <Text content="Hero Text" variant="hero" />
    <Text content="Title Text" variant="title" />
    <Text content="Subtitle Text" variant="subtitle" />
    <Text content="Body Text" variant="body" />
    <Text content="Caption Text" variant="caption" />
  </div>
);

// 颜色展示
export const Colors = () => (
  <div className="space-y-2">
    <Text content="Primary" color="primary" />
    <Text content="Secondary" color="secondary" />
    <Text content="Muted" color="muted" />
    <Text content="Accent" color="accent" />
  </div>
);

// 截断展示
export const Truncated = () => (
  <div className="w-48">
    <Text
      content="这是一段很长的文本，需要被截断显示"
      truncate
      lines={2}
    />
  </div>
);

// 边缘情况
export const EdgeCases = () => (
  <div className="space-y-2">
    <Text content="" variant="body" />  {/* 空文本 */}
    <Text content="Special chars: <>&\"'" variant="body" />  {/* 特殊字符 */}
    <Text content="Emoji: 👨‍💻 🚀 🎉" variant="body" />  {/* Emoji */}
  </div>
);
```

### 4.3 Unified Display System - 统一展示系统

#### 4.3.1 在提取结果区的应用

```typescript
// ExtractionResultDisplay.tsx
export const ExtractionResultDisplay: React.FC<{
  data: Record<string, unknown>;
  config: DisplayConfig;
}> = ({ data, config }) => {
  // 使用原子组件组合
  return (
    <div className="space-y-6">
      {/* 核心信息组 */}
      <FieldGroup title="核心信息">
        <Text content={data.name} variant="hero" />
        <Text content={data.currentPosition} variant="title" />
        <ChipCloud items={data.coreSkills} colorScheme="skill" />
      </FieldGroup>

      {/* 教育经历时间线 */}
      {data.education?.length > 0 && (
        <FieldGroup title="教育背景">
          <Timeline
            items={data.education}
            format={{
              title: 'school',
              subtitle: 'degree',
              period: 'graduationYear',
            }}
          />
        </FieldGroup>
      )}

      {/* 工作经历时间线 */}
      {data.workExperience?.length > 0 && (
        <FieldGroup title="工作经历">
          <Timeline
            items={data.workExperience}
            format={{
              title: 'companyName',
              subtitle: 'workPosition',
              period: 'workDuration',
              description: 'responsibilities',
            }}
          />
        </FieldGroup>
      )}
    </div>
  );
};
```

#### 4.3.2 在 AI 问答区的应用

**注意**: `MarkdownContent` 是现有的 Markdown 渲染组件（位于 `src/renderer/components/MarkdownContent.tsx`），**不属于 Primitive UI Library**。它是专门用于渲染 Markdown 文本的独立组件，将在新架构中继续使用。

```typescript
// AnswerDisplay.tsx
import { Text, BulletList, CollapsiblePanel } from '@/renderer/components/primitives';
import { MarkdownContent } from '@/renderer/components/MarkdownContent';

export const AnswerDisplay: React.FC<{
  answer: AnswerPayload;
}> = ({ answer }) => {
  return (
    <div className="space-y-6">
      {/* Summary - 使用 Text */}
      <Text content={answer.summary} variant="title" />

      {/* Key Points - 使用 BulletList */}
      <BulletList
        items={answer.keyPoints}
        maxVisible={6}
        renderItem={(item) => <MarkdownContent content={item} />}
      />

      {/* Explanation - 使用 CollapsiblePanel */}
      <CollapsiblePanel title="详细解释" defaultOpen={false}>
        <MarkdownContent content={answer.explanation} />
      </CollapsiblePanel>

      {/* Reasoning - 使用 CollapsiblePanel */}
      {answer.reasoning && (
        <CollapsiblePanel title="推理过程" defaultOpen={false}>
          <Text content={answer.reasoning} variant="body" color="muted" />
        </CollapsiblePanel>
      )}
    </div>
  );
};
```

### 4.4 旧代码弃用与删除计划

#### 4.4.1 弃用清单

**必须标记为弃用的文件**:

| 文件路径 | 弃用原因 | 替换方案 |
|---------|---------|---------|
| `src/renderer/features/interview/ui/smartLayout/HeroLayout.tsx` | 被 SmartHero 替代 | `Text` (variant="hero") |
| `src/renderer/features/interview/ui/smartLayout/TextLayout.tsx` | 被 SmartText 替代 | `Text` |
| `src/renderer/features/interview/ui/smartLayout/ListLayout.tsx` | 被 SmartList 替代 | `BulletList` |
| `src/renderer/features/interview/ui/smartLayout/ChipsLayout.tsx` | 被 SmartChips 替代 | `ChipCloud` |
| `src/renderer/features/interview/ui/smartLayout/CollapsibleLayout.tsx` | 被 SmartCollapsible 替代 | `CollapsiblePanel` |
| `src/renderer/features/interview/hooks/interviewContextStructuredInfo.ts` | 旧解析逻辑 | `RobustJsonParser` |
| `src/lib/ai/extraction/normalizers/smartNormalizer.ts` | 功能被新解析器覆盖 | `RobustJsonParser` |
| `src/lib/ai/extraction/adapters/resumeAdapter.ts` (`buildStructuredFieldEntries`) | 旧字段构建逻辑 | `StructureFlattener` |

**弃用标记格式**:
```typescript
/**
 * @deprecated Use {@link RobustJsonParser} from `@/lib/json` instead.
 * This module will be removed in v2.0 (target: 2026-07-01).
 *
 * Migration guide:
 * ```typescript
 * // Old
 * import { smartNormalize } from './smartNormalizer';
 * const result = smartNormalize(data);
 *
 * // New
 * import { RobustJsonParser } from '@/lib/json';
 * const parser = new RobustJsonParser();
 * const result = parser.parse(data, config);
 * ```
 */
export const smartNormalize = ...
```

#### 4.4.2 删除时间表

| 阶段 | 日期 | 行动 |
|-----|------|------|
| **标记弃用** | Week 1 Day 1 | 所有旧文件添加 `@deprecated` |
| **迁移期** | Week 1 ~ Week 6 | 所有调用点迁移到新组件 |
| **冻结期** | Week 6 ~ Week 13 | 禁止新增旧组件调用 |
| **彻底删除** | 2026-07-01 (v2.0) | 删除所有弃用文件 |

---

## 5. 测试策略

### 5.1 RobustJsonParser 测试

**单元测试覆盖**:
- 每种格式错误的修复逻辑
- 嵌套结构的扁平化
- Schema 验证规则
- 错误恢复机制

**测试数据**:
使用真实的3个 debug 文件作为测试用例。

### 5.2 Primitive UI Library 测试

**Storybook 全覆盖**:
- 每个组件的所有 props 变体
- 边缘情况（空值、超长文本、特殊字符）
- 交互状态（hover, active, disabled）

**单元测试**:
- 渲染输出正确性
- Props 传递
- 事件处理

---

## 6. 实施计划

### Phase 1: 基础架构 (Week 1)

**Day 1**: 标记弃用
- 所有旧文件添加 `@deprecated` 标记

**Day 2-3**: RobustJsonParser
- 实现 InputSanitizer
- 实现 StructureFlattener
- 编写单元测试

**Day 4**: Primitive UI Library (Part 1)
- 实现 Text, BulletList, ChipCloud 组件
- Storybook 全覆盖

**Day 5**: 集成测试
- 使用 debug 文件测试解析器
- 验证组件正确性

### Phase 2: 重构展示层 (Week 2)

**Day 1-2**: 重构提取结果区
- 重写 GroupedUniversalLayout 使用新原子组件
- 实现 Timeline, DataTable 组件

**Day 3-4**: 重构 AI 问答区
- 重写 AnswerAreaResult 使用新原子组件
- 集成 MarkdownContent

**Day 5**: 迁移旧代码
- 所有调用点迁移到新组件
- 验证无旧组件残留引用

### Phase 3: 清理与验证 (Week 3)

**注意**: 根据删除时间表 (4.4.2)，旧代码的彻底删除将在 2026-07-01 (v2.0) 进行。Phase 3 是为删除做准备。

**Day 1-2**: 准备删除清单
- 验证所有弃用文件的调用点已迁移
- 创建删除检查清单
- 更新导入路径（为新组件）

**Day 3-4**: 端到端测试
- 完整功能测试
- 性能测试

**Day 5**: 文档与发布
- 更新开发文档
- 发布迁移指南

---

## 7. 风险评估与缓解

| 风险 | 影响 | 缓解措施 |
|-----|------|---------|
| 新解析器 Bug | 高 | 使用 debug 文件充分测试；保留旧解析器作为 fallback |
| UI 回归 | 中 | 所有组件 Storybook 全覆盖；视觉回归测试 |
| 性能下降 | 低 | 解析器使用惰性求值；组件使用 React.memo |
| 迁移遗漏 | 中 | 代码审查 checklist；静态分析检查弃用调用 |

---

## 8. 附录

### 8.1 参考文档

- [Smart Normalizer 现状](src/lib/ai/extraction/normalizers/smartNormalizer.ts)
- [Resume Adapter 现状](src/lib/ai/extraction/adapters/resumeAdapter.ts)
- [GroupedUniversalLayout 现状](src/renderer/features/interview/ui/smartLayout/components/GroupedUniversalLayout.tsx)

### 8.2 术语表

- **RobustJsonParser**: 三层 JSON 解析引擎
- **Primitive UI**: 原子级纯展示组件
- **StructureFlattener**: 将嵌套对象扁平化为标准格式的层
- **SchemaValidator**: 验证字段类型并补全缺失字段的层

---

**文档结束**

**下一步**: 提交此设计文档进行审核。