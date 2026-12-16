### Step 9.1 — Card 化 UI 结构（含导航、操作与状态解耦）

#### Overview
基于现有 UI 重构页面结构，引入 InterviewCard 作为核心内容单元，
支持多卡片切换、编辑、动画，并将 STT / AI 状态从内容结构中解耦。

---

#### UI Layout（完整页面结构）

+------------------------------------------------------------+
| HeaderBar                                                  |
|                                                            |
|  AppTitle                                                  |
|                                                            |
|  Navigation:                                               |
|   [ Cards ▾ ]   [ History ]   [ Export ]   [ Settings ]   |
|                                                            |
|  Quick Controls:                                           |
|   [ Audio Source ▾ ]   [ Transparency ▾ ]   [ Pin ]       |
|                                                            |
+------------------------------------------------------------+
| CardViewport                                               |
|                                                            |
|  +------------------------------------------------------+  |
|  | InterviewCard (active)                               |  |
|  |                                                      |  |
|  |  QuestionEditor                                      |  |
|  |                                                      |  |
|  |  AnswerViewer                                        |  |
|  |                                                      |  |
|  +------------------------------------------------------+  |
|                                                            |
+------------------------------------------------------------+
| StatusBar                                                  |
|                                                            |
|  STT: Idle | Listening        AI: Idle | Generating | Err |
|                                                            |
|  Hint: ← / → Switch Cards                                  |
|                                                            |
+------------------------------------------------------------+

---

#### InterviewCard（内容单元结构）

+----------------------------------------------------------+
| InterviewCard                                            |
|                                                          |
|  +----------------------------------------------------+  |
|  | QuestionEditor                                     |  |
|  |                                                    |  |
|  |  [ Editable Question Text Area ]                   |  |
|  |                                                    |  |
|  |  (STT Live Transcript Overlay)                      |  |
|  |                                                    |  |
|  |  [ Get Answer ]    [ Refine Question ]              |  |
|  +----------------------------------------------------+  |
|                                                          |
|  +----------------------------------------------------+  |
|  | AnswerViewer                                       |  |
|  |                                                    |  |
|  |  Summary                                           |  |
|  |  ----------------------------------------------    |  |
|  |                                                    |  |
|  |  Key Points                                        |  |
|  |  - point 1                                         |  |
|  |  - point 2                                         |  |
|  |                                                    |  |
|  |  Explanation (collapsible)                         |  |
|  +----------------------------------------------------+  |
|                                                          |
+----------------------------------------------------------+

---

#### QuestionEditor（问题编辑与 STT 实时转写）

+----------------------------------------------------------+
| QuestionEditor                                           |
|                                                          |
|  +----------------------------------------------------+  |
|  | Editable Question Text Area                        |  |
|  |                                                    |  |
|  |  User can type or edit freely                      |  |
|  +----------------------------------------------------+  |
|                                                          |
|  +----------------------------------------------------+  |
|  | STT Live Transcript (Overlay Layer)                |  |
|  |                                                    |  |
|  |  🎙 Listening                                      |  |
|  |  "how do you handle edge cases..."                 |  |
|  +----------------------------------------------------+  |
|                                                          |
|  [ Get Answer ]    [ Refine Question ]                  |
|                                                          |
+----------------------------------------------------------+

---

#### AnswerViewer（状态不影响结构）

AI Generating:

+----------------------------------------------------------+
| AnswerViewer                                             |
|                                                          |
|  [ Skeleton Block ]                                      |
|  [ Skeleton Block ]                                      |
|                                                          |
+----------------------------------------------------------+

AI Done:

+----------------------------------------------------------+
| AnswerViewer                                             |
|                                                          |
|  Summary                                                 |
|  ----------------------------------------------          |
|                                                          |
|  Key Points                                              |
|  - ...                                                   |
|  - ...                                                   |
|                                                          |
|  Explanation (collapsed / expanded)                      |
|                                                          |
+----------------------------------------------------------+

AI Error:

+----------------------------------------------------------+
| AnswerViewer                                             |
|                                                          |
|  ❌ Failed to generate answer                            |
|                                                          |
|  [ Retry ]                                               |
|                                                          |
+----------------------------------------------------------+

---

#### StatusBar（过程状态，仅提示）

+------------------------------------------------------------+
| StatusBar                                                  |
|                                                            |
|  STT: Idle | Listening                                     |
|  AI : Idle | Generating | Done | Error                     |
|                                                            |
|  Hint: ← / → Switch Cards                                  |
|                                                            |
+------------------------------------------------------------+

---

#### Card 切换视口（动画语义）

+------------------------------------------------------------+
| CardViewport                                               |
|                                                            |
|   <--- Previous Card            Active Card --->           |
|                                                            |
|  +----------------------+    +----------------------+     |
|  | InterviewCard        |    | InterviewCard        |     |
|  | (inactive)           |    | (active)             |     |
|  +----------------------+    +----------------------+     |
|                                                            |
+------------------------------------------------------------+

---

#### HeaderBar 功能结构汇总

HeaderBar
 ├─ AppTitle
 ├─ Navigation
 │   ├─ Cards ▾
 │   ├─ History
 │   ├─ Export
 │   └─ Settings
 └─ Quick Controls
     ├─ Audio Source ▾
     ├─ Transparency ▾
     └─ Pin / Unpin (Always On Top)

---

#### 关键结构约束

- Card 是 UI 层内容结构，不依赖 STT / AI 状态
- QuestionEditor 始终可编辑
- STT 实时转写仅作为 Overlay Layer
- Card 切换不触发任何 Intent
- StatusBar 不决定内容是否渲染

### Step 9.2.7（补丁） — 适配Pending Question的UI参考
+------------------------------------------------------------+
| HeaderBar                                                  |
+------------------------------------------------------------+
| PendingQuestionPanel                                      |
|                                                            |
|  🆕 New question detected                                  |
|                                                            |
|  +----------------------------------------------------+  |
|  | Editable Pending Question Text Area                |  |
|  |                                                    |  |
|  |  (can edit manually)                               |  |
|  +----------------------------------------------------+  |
|  [ Get Answer ]                                           |
|                                                            |
|  STT Live Transcript Overlay                              |
|  ------------------------------------------------------    |
|  🎙 Listening                                              |
|  "how do you handle edge cases..."                         |
|                                                            |
|  [ Overwrite ]   [ Merge ]   [ Ignore ]                    |
|                                                            |
+------------------------------------------------------------+
| CardViewport                                               |
|                                                            |
|  +------------------------------------------------------+  |
|  | InterviewCard (active)                               |  |
|  |                                                      |  |
|  |  QuestionEditor                                      |  |
|  |                                                      |  |
|  |  [ Editable Question Text Area ]                     |  |
|  |                                                      |  |
|  |  (manual edit only)                                  |  |
|  |                                                      |  |
|  |  [ Regenerate Answer ]                               |  |
|  |                                                      |  |
|  |  AnswerViewer                                        |  |
|  |                                                      |  |
|  +------------------------------------------------------+  |
|                                                            |
+------------------------------------------------------------+
| StatusBar                                                  |
|                                                            |
|  STT: Idle | Listening        AI: Idle | Generating | Err |
|                                                            |
|  Hint: ← / → Switch Cards                                  |
|                                                            |
+------------------------------------------------------------+

修改：
- QuestionEditor仅允许被手动修改，按钮显示为（重新生成答案）
- PendingQuestionBanner应该向原先的QuestionEditor部分，既能手动编辑，也能从STT Live Transcript Overlay获得覆盖/合并/忽略新问题的文本