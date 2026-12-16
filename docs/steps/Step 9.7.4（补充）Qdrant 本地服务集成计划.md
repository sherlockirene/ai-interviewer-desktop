<!-- Step 9.7.4 supplement: Qdrant local service integration plan. -->
# Step 9.7.4（补充）— Qdrant 本地服务集成计划（方案 1）

## 目标

在不改变既有 MemoryProvider / ContextAssembler / AI flow 的前提下，将 Qdrant 作为“应用内置的本地服务”运行，用户无需安装 Docker，即可使用长期记忆的向量存储能力，并为未来接入远程 Qdrant（方案 2）预留扩展点。

## 范围与边界

- 仅新增 **Qdrant 本地服务管理** 与 **运行时配置接入**。
- 不修改 prompt 结构与顺序、不触碰 AI flow/Intent/状态机。
- Vector Store 仍只通过 LangChainMemoryProvider 间接使用。
- 失败必须安全降级：search 返回 `[]`，write 为 no-op。
- 不在本补充中实现成本控制、缓存、数据清理（留给 Step 9.8）。

## 设计原则

- **Composition Root**：Vector Store 的实例化仍在 renderer 装配阶段完成。
- **主进程负责本地服务生命周期**：启动/停止/健康检查/端口检测。
- **UI 仅显示状态**：UI 不直接控制或调用 Qdrant。
- **故障可降级**：Qdrant 不可用不影响主流程。

## 阶段计划

### Phase 1 — 最小可用（Local Service Auto-Start）（已完成）

1) **主进程新增 QdrantServiceManager**
   - 位置：`src/main/`。
   - 职责：检测端口 → 启动子进程 → 健康检查 → 停止/清理。
   - 日志：使用 `Logger`，仅记录状态与错误，不记录用户数据。

2) **启动时机**
   - App 启动后自动检测本地 Qdrant 是否可用。
   - 若不可用则尝试启动本地二进制。
   - 启动失败时记录降级日志，允许应用继续运行。

3) **数据目录**
   - 使用 `app.getPath('userData')/qdrant`。
   - 明确目录创建与权限失败的降级策略。

4) **健康检查**
   - 使用 HTTP health endpoint 检测。
   - 失败则降级并记录 `memory.vectorstore.degraded` 相关 debug 日志。

### Phase 2 — 配置化与状态暴露

1) **配置项**
   - 启用开关（默认开启）。
   - 端口（默认 6333）。
   - 数据目录（默认 userData/qdrant）。

2) **状态暴露**
   - Preload IPC 暴露 `QdrantStatus`（running / failed / starting）。
   - Renderer 仅展示状态，不直接控制启动。

### Phase 3 — 打包与分发

1) **多平台二进制**
   - 将 Qdrant 二进制打包到 `resources/`。
   - electron-builder 增加资源拷贝配置。

2) **版本管理**
   - 启动时对比版本号，不一致时重启服务。

### Phase 4 — 为方案 2 预留扩展点

1) **统一 VectorStore 配置入口**
   - `Qdrant URL` 来源可切换：本地服务 or 远端配置。

2) **迁移策略（占位）**
   - 后续支持本地 → 远端同步或迁移。

## 关键实现点（约束）

- Vector Store 的连接与实例化仍在 renderer 装配阶段完成。
- LangChainMemoryProvider 仅通过 DI 接收 vector store。
- Qdrant 服务的启动与状态检测仅由 main process 负责。
- 所有失败路径必须安全降级，不影响 AI 主流程。

## 验收清单（补充）

- Qdrant 未安装/不可启动时：
  - 应用可正常运行。
  - MemoryProvider.search 返回 `[]`。
  - MemoryProvider.write 不抛错。
- Qdrant 本地服务可启动时：
  - Vector Store 正常可用（search 能返回写入内容）。
  - Prompt 结构保持 Memory → Short-term → Current question。

---

本文件为 Step 9.7.4 的补充执行计划，用于方案 1（本地 Qdrant 服务）的落地与后续方案 2 的扩展对齐。
