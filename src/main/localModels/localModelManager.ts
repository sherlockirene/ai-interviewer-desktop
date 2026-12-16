/** 中文：各 Local 能力共用的模型部署状态机，拥有队列、持久目录和取消边界。 */
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  LOCAL_MODEL_CATALOG,
  LOCAL_MODEL_OSS_BASE,
  validateLocalModelFile,
} from 'shared/localModels/catalog';
import type {
  LocalModelAction,
  LocalModelDescriptor,
  LocalModelId,
  LocalModelSnapshot,
  LocalModelsState,
} from 'shared/localModels/types';
import { adoptLocalModel } from './adoptLocalModel';
import { downloadModelFile, modelFileSize } from './modelFileDownload';
/** 中文：仅主进程装配可注入根目录/目录清单及网络，Renderer没有这些权限。 */
export const createLocalModelManager = async (options: {
  /** 中文：应用userData中的持久资源目录，不包含应用版本。 */
  root: string;
  /** 中文：仅升级时导入旧资源，不接收Renderer传递的路径。 */
  legacyRoots?: Partial<Record<LocalModelId, string>>;
  /** 中文：组合根发现的旧扁平文件映射，不允许窗口提供路径。 */
  legacyFiles?: Partial<Record<LocalModelId, Readonly<Record<string, string>>>>;
  /** 中文：默认随包固定模型声明，测试可使用微型夹具。 */
  catalog?: readonly LocalModelDescriptor[];
  /** 中文：生产只读OSS地址，测试可注入受控HTTP服务。 */
  baseUrl?: string;
  /** 中文：随包只读运行库探针，部署数据与运行库可用性分别记录。 */
  runtimeReady?: (model: LocalModelDescriptor) => boolean;
  /** 中文：仅测试替换网络。 */
  fetcher?: typeof fetch;
  /** 中文：删除文件的受控边界，测试可验证进行中与失败状态。 */
  removeDirectory?: (path: string) => Promise<void>;
}) => {
  const catalog = options.catalog ?? LOCAL_MODEL_CATALOG;
  const removeDirectory =
    options.removeDirectory ??
    (async (path: string) => rm(path, { recursive: true, force: true }));
  for (const model of catalog)
    for (const file of model.files) validateLocalModelFile(file);
  await mkdir(options.root, { recursive: true });
  const stateFile = join(options.root, 'state.json');
  let saved: { prompted?: boolean; tasks?: Record<string, string> } = {};
  try {
    const record: unknown = JSON.parse(await readFile(stateFile, 'utf8'));
    if (record && typeof record === 'object' && !Array.isArray(record))
      saved = record;
  } catch {
    /* 中文：首次启动无记录，不自动下载。 */
  }
  let state: LocalModelsState = {
    prompted: saved.prompted === true,
    models: catalog.map(model => ({
      model,
      runtimeReady: options.runtimeReady?.(model) === true,
      phase: 'missing',
      downloadedBytes: 0,
    })),
  };
  const modelRoot = (id: LocalModelId) => {
    const model = catalog.find(item => item.id === id);
    if (!model) throw new Error('local_model_unknown');
    return join(options.root, model.id, model.version);
  };
  const stagingRoot = (id: LocalModelId) => `${modelRoot(id)}.partial`;
  for (const item of state.models) {
    const root = modelRoot(item.model.id);
    let deployed = false;
    try {
      const record = JSON.parse(
        await readFile(join(root, 'deployment.json'), 'utf8')
      );
      deployed =
        record.version === item.model.version &&
        (
          await Promise.all(
            item.model.files.map(
              async file =>
                (await modelFileSize(join(root, file.relativePath))) ===
                file.sizeBytes
            )
          )
        ).every(Boolean);
    } catch {
      /* 中文：不完整部署不能宣称就绪。 */
    }
    if (!deployed)
      deployed = await adoptLocalModel(
        item.model,
        options.legacyRoots?.[item.model.id],
        root,
        options.legacyFiles?.[item.model.id]
      ).catch(() => false);
    if (deployed) {
      item.phase = 'ready';
      item.downloadedBytes = item.model.sizeBytes;
    } else if (
      saved.tasks?.[item.model.id] === 'paused' ||
      saved.tasks?.[item.model.id] === 'downloading' ||
      saved.tasks?.[item.model.id] === 'queued' ||
      saved.tasks?.[item.model.id] === 'verifying'
    ) {
      item.phase = 'paused';
      for (const file of item.model.files)
        item.downloadedBytes += Math.min(
          file.sizeBytes,
          (await modelFileSize(
            join(stagingRoot(item.model.id), file.relativePath)
          )) ||
            (await modelFileSize(
              join(stagingRoot(item.model.id), `${file.relativePath}.part`)
            ))
        );
    }
  }
  const listeners = new Set<() => void>();
  let active:
    | { id: LocalModelId; controller: AbortController; done: Promise<void> }
    | undefined;
  let disposed = false;
  let saveChain = Promise.resolve();
  const persist = () => {
    const record = JSON.stringify({
      prompted: state.prompted,
      tasks: Object.fromEntries(
        state.models.map(item => [item.model.id, item.phase])
      ),
    });
    saveChain = saveChain
      .catch(() => undefined)
      .then(async () => {
        await writeFile(`${stateFile}.tmp`, record);
        await rename(`${stateFile}.tmp`, stateFile);
      });
    return saveChain;
  };
  const update = (id: LocalModelId, patch: Partial<LocalModelSnapshot>) => {
    state = {
      ...state,
      models: state.models.map(item =>
        item.model.id === id ? { ...item, ...patch } : item
      ),
    };
    for (const listener of listeners) listener();
  };
  const drain = () => {
    if (active || disposed) return;
    const item = state.models.find(item => item.phase === 'queued');
    if (!item) return;
    const id = item.model.id;
    const controller = new AbortController();
    update(id, { phase: 'downloading', error: undefined });
    const run = async () => {
      await persist();
      let completed = 0;
      for (const file of item.model.files) {
        controller.signal.throwIfAborted();
        await downloadModelFile({
          file,
          destination: join(stagingRoot(id), file.relativePath),
          url: `${options.baseUrl ?? LOCAL_MODEL_OSS_BASE}/files/${file.sha256}`,
          signal: controller.signal,
          fetcher: options.fetcher ?? fetch,
          progress: bytes =>
            update(id, {
              downloadedBytes: Math.max(
                item.downloadedBytes,
                completed + bytes
              ),
            }),
        });
        completed += file.sizeBytes;
      }
      controller.signal.throwIfAborted();
      update(id, { phase: 'verifying' });
      await writeFile(
        join(stagingRoot(id), 'deployment.json'),
        JSON.stringify({ version: item.model.version })
      );
      controller.signal.throwIfAborted();
      await mkdir(join(options.root, id), { recursive: true });
      await rm(modelRoot(id), { recursive: true, force: true });
      await rename(stagingRoot(id), modelRoot(id));
      if (controller.signal.aborted) return;
      update(id, { phase: 'ready', downloadedBytes: item.model.sizeBytes });
    };
    const done = run()
      .catch(error => {
        if (!controller.signal.aborted)
          update(id, {
            phase: 'failed',
            error:
              error instanceof Error &&
              /^local_model_[a-z_]+$/.test(error.message)
                ? error.message
                : 'local_model_download_failed',
          });
      })
      .finally(async () => {
        await persist().catch(() => undefined);
        active = undefined;
        drain();
      });
    active = { id, controller, done };
  };
  // 中文：取消必须完成清理后才允许同一模型重启，防止旧任务删除新下载。
  const actions = new Map<LocalModelId, Promise<void>>();
  const performAction = async (id: LocalModelId, action: LocalModelAction) => {
    const item = state.models.find(item => item.model.id === id);
    if (!item) throw new Error('local_model_unknown');
    if (disposed) throw new Error('local_model_service_stopped');
    if (action === 'download') {
      if (item.runtimeReady === false)
        throw new Error('local_model_runtime_unavailable');
      if (['ready', 'queued', 'downloading', 'verifying'].includes(item.phase))
        return;
      update(id, { phase: 'queued', error: undefined });
      await persist();
      drain();
      return;
    }
    if (action === 'delete') {
      if (item.phase !== 'ready') throw new Error('local_model_not_deployed');
      update(id, { phase: 'deleting', error: undefined });
      try {
        await persist();
        await removeDirectory(stagingRoot(id));
        await removeDirectory(modelRoot(id));
        update(id, {
          phase: 'missing',
          downloadedBytes: 0,
          error: undefined,
        });
        await persist();
      } catch (error) {
        let remainsReady = false;
        try {
          const record = JSON.parse(
            await readFile(join(modelRoot(id), 'deployment.json'), 'utf8')
          );
          remainsReady =
            record.version === item.model.version &&
            (
              await Promise.all(
                item.model.files.map(
                  async file =>
                    (await modelFileSize(
                      join(modelRoot(id), file.relativePath)
                    )) === file.sizeBytes
                )
              )
            ).every(Boolean);
        } catch {
          /* 中文：删除中断后资源校验不完整，恢复为未部署，允许重新部署修复。 */
        }
        update(id, {
          phase: remainsReady ? 'ready' : 'missing',
          downloadedBytes: remainsReady ? item.model.sizeBytes : 0,
          error: undefined,
        });
        await persist().catch(() => undefined);
        throw error;
      }
      return;
    }
    const job = active?.id === id ? active : undefined;
    if (item.phase === 'ready') return;
    update(id, {
      phase: action === 'pause' ? 'paused' : 'missing',
      error: undefined,
    });
    job?.controller.abort();
    if (job) await job.done;
    if (action === 'cancel') {
      await rm(stagingRoot(id), { recursive: true, force: true });
      await rm(modelRoot(id), { recursive: true, force: true });
      update(id, { phase: 'missing', downloadedBytes: 0 });
    }
    await persist();
  };
  return {
    getState: () => state,
    modelRoot,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dismissPrompt: async () => {
      state = { ...state, prompted: true };
      for (const listener of listeners) listener();
      await persist();
    },
    action: (id: LocalModelId, action: LocalModelAction) => {
      const previous = actions.get(id) ?? Promise.resolve();
      const task = previous
        .catch(() => undefined)
        .then(() => performAction(id, action));
      actions.set(id, task);
      return task.finally(() => {
        if (actions.get(id) === task) actions.delete(id);
      });
    },
    shutdown: async () => {
      disposed = true;
      for (const item of state.models)
        if (['queued', 'downloading', 'verifying'].includes(item.phase))
          update(item.model.id, { phase: 'paused' });
      const job = active;
      job?.controller.abort();
      await job?.done;
      await Promise.allSettled([...actions.values()]);
      await persist();
      listeners.clear();
    },
  };
};
/** 中文：主进程和IPC共享同一个部署服务实例类型。 */
export type LocalModelManager = Awaited<
  ReturnType<typeof createLocalModelManager>
>;
