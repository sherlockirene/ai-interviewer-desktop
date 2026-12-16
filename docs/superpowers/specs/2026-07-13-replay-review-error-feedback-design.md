# 复盘与评分生成错误反馈设计

## 目标

统一单卡复盘、本轮复盘、单题评分、下一题草稿和整轮评分的生成错误语义。

- 持久化稳定错误码、中文安全提示和重试语义。
- 不向 metadata 或 UI 暴露供应商原始响应、英文堆栈或请求正文。
- 在既有面板内展示错误码，便于与诊断日志关联。
- 保留现有重新生成入口，不引入新弹窗、全局通知或 AI 调用协议变更。

## 范围

### 包含

- 建立复盘领域的统一安全错误映射器。
- 将现有单卡复盘、单题评分、下一题草稿、本轮复盘和整轮评分接入映射器。
- 在 `ReplayReviewPanel` 与 `InterviewerReviewPanel` 显示用户提示和稳定错误码。
- 为两类面板补充或扩展 Storybook 错误状态。
- 通过单元测试覆盖映射、持久化和展示行为。

### 不包含

- 修改 main、preload、provider 或后端错误协议。
- 变更 AI 请求、取消机制、数据库表结构或成功链路。
- 为供应商原始异常逐项创建产品错误码。
- 新增弹窗、复制按钮、错误详情抽屉或全局通知。

## 错误分类

映射器的输出保持现有安全错误结构：

```ts
type ReviewSafeError = {
  code: string;
  message: string;
  retryable: boolean;
};
```

| 分类 | 错误码 | 用户提示 | 可重试 |
| --- | --- | --- | --- |
| 缺少实际回答 | `candidate_answer_required` | 请先保存候选人的实际回答。保存回答后即可生成评分。 | 否 |
| 单卡复盘结果无效 | `invalid_replay_card_review` | 模型未生成有效的单卡复盘，请重试或更换模型。 | 是 |
| 整轮复盘结果无效 | `invalid_replay_session_review` | 模型未生成有效的本轮复盘，请重试或更换模型。 | 是 |
| 单题评分结果无效 | `invalid_interviewer_assessment` | 模型未生成有效的单题评分，请重试或更换模型。 | 是 |
| 下一题草稿结果无效 | `invalid_next_question_draft` | 模型未生成有效的下一题草稿，请重试或更换模型。 | 是 |
| 整轮评分结果无效 | `invalid_interviewer_session_review` | 模型未生成有效的整轮评分，请重试或更换模型。 | 是 |
| 生成中断 | `generation_interrupted` | 上次生成因程序退出或中断而未完成，请重试。 | 是 |
| 服务未选择 | `provider_source_not_selected` | 请先在设置中选择 AI 服务。 | 否 |
| 服务未配置 | `provider_not_configured` | 请先在设置中完成 AI 服务配置。 | 否 |
| 权限不足 | `permission_denied` | 当前账号无权使用 AI 生成，请登录或检查套餐。 | 否 |
| 超时 | `timeout` | 生成超时，请稍后重试；内容较长时可减少卡片后再生成。 | 是 |
| 临时服务异常 | `retryable` | AI 服务暂时不可用，请稍后重试。 | 是 |
| 不可恢复服务错误 | `fatal` | AI 服务返回不可恢复错误，请检查模型配置。 | 否 |
| 未知供应商异常 | `provider_error` | AI 服务调用失败，请检查模型服务后重试。 | 是 |

该集合覆盖所有用户可行动的错误类别。未知供应商异常不保留原文，统一安全归入 `provider_error`。

## 架构与数据流

新增纯函数 `mapReviewGenerationError(error, task)`：

1. 优先识别共享 `AppError` 和现有超时标记。
2. 识别复盘领域已知错误码。
3. 根据任务类型生成模型输出无效的具体提示。
4. 未识别异常映射为 `provider_error`，不透传原始 message。

调用方继续写入既有 card/session metadata；不增加字段，也不变更读取和恢复协议。取消请求仍由现有取消逻辑处理，不转为错误 metadata。

## UI 规格

错误区的固定内容层级为：

```text
用户可读的中文提示
可执行的下一步建议

错误码：stable_error_code
```

- 错误码使用低对比度小字号，文本可选中。
- 缺少实际回答只直接显示提示，不增加禁用按钮、额外流程或特殊视觉组件。
- 保留原有重新生成入口；本次不改变按钮布局和可用性。
- 下一题草稿沿用已有的 `retryable` 重试按钮逻辑。
- `ReplayReviewPanel` 和 `InterviewerReviewPanel` 的 Storybook 均应覆盖至少一个模型无效输出错误状态；面试官面板额外覆盖缺少实际回答状态。

## 验收与验证

严格 TDD：每项行为先写失败测试，再实现最小代码。

1. 映射表覆盖全部定义的错误类别和未知异常兜底。
2. 原始 provider message 不会进入安全错误 message。
3. `candidate_answer_required` 持久化为不可重试，但 UI 仅显示直接提示。
4. 两个面板显示稳定错误码。
5. 既有 `generation_interrupted` 恢复行为保持不变。
6. Storybook 包含新增或更新的错误状态。
7. 测试严格串行运行；通过相关单测、`pnpm typecheck` 和完整 `pnpm test`。

## 范围自检

- 无待定项、占位符或未决错误码。
- 错误码、重试语义、UI 文案和测试验收一致。
- 不涉及底层协议或跨进程改动，能由单一实现计划覆盖。
