import type { AiAnswerState } from '../../domain/ai/contracts';
import { AiTaskRequestController } from '../flows/ai/aiTaskRequestController';
import {
  getAiTaskPresentationRegistry,
  type AiTaskPresentationRegistry,
} from '../flows/ai/aiTaskPresentationStore';
import { toAiAnswerStateView } from '../flows/ai/aiTaskAnswerView';

/** 中文：Live 面试 AI 状态门面；结果状态由公共请求控制器和 Store 共同投影。 */
export class AiSessionController {
  private readonly requestController: AiTaskRequestController;
  /** 中文：所有 Live 请求共用的页面快照注册表；每个请求仍使用独立作用域。 */
  private readonly presentationRegistry: AiTaskPresentationRegistry;
  /** 中文：已经交给会话门面的请求控制器及其聚合订阅。 */
  private readonly trackedRequestControllers = new Map<
    AiTaskRequestController,
    {
      /** 中文：控制器创建顺序，决定会话门面当前投影哪一次请求。 */
      sequence: number;
      /** 中文：控制器是否已完成业务执行，完成后可在非最新时释放。 */
      released: boolean;
      /** 中文：会话门面绑定的低频状态订阅解除函数。 */
      unsubscribe: () => void;
    }
  >();
  /** 中文：最新创建的请求控制器；页面状态投影始终指向它，避免旧请求覆盖新请求。 */
  private latestRequestController: AiTaskRequestController;
  /** 中文：Live 请求控制器的本地顺序号，不参与 Provider 请求或计费。 */
  private requestControllerSequence = 0;
  /** 中文：低频状态订阅者；只收到当前最新请求的生命周期。 */
  private readonly listeners = new Set<(state: AiAnswerState) => void>();

  constructor(
    requestController?: AiTaskRequestController,
    /** 中文：可选的公共页面快照注册表，测试和运行时可注入同一实例。 */
    options: { registry?: AiTaskPresentationRegistry } = {}
  ) {
    this.presentationRegistry =
      options.registry ?? getAiTaskPresentationRegistry();
    this.requestController =
      requestController ??
      new AiTaskRequestController({
        registry: this.presentationRegistry,
      });
    this.latestRequestController = this.requestController;
    this.trackRequestController(this.requestController, 0);
  }

  /** 中文：清理所有请求控制器资源；不再维护任何 QA 专属结果 Map。 */
  public destroy(): void {
    for (const [controller, tracked] of this.trackedRequestControllers) {
      tracked.unsubscribe();
      controller.dispose();
    }
    this.trackedRequestControllers.clear();
    this.listeners.clear();
  }

  /** 中文：暴露通用请求控制能力，供应用层和取消边界使用。 */
  public getRequestController(): AiTaskRequestController {
    return this.requestController;
  }

  /** 中文：返回会话门面当前投影的最新请求控制器，供公共取消和重置边界使用。 */
  public getLatestRequestController(): AiTaskRequestController {
    return this.latestRequestController;
  }

  /**
   * 中文：为一次新的 Live AI 请求创建独立控制器。
   *
   * 控制器之间不共享 generation、Presentation Store 或取消作用域；会话门面
   * 仅把最新控制器投影给兼容的低频 getState/subscribe 调用。
   */
  public createRequestController(): AiTaskRequestController {
    const controller = new AiTaskRequestController({
      registry: this.presentationRegistry,
    });
    this.requestControllerSequence += 1;
    this.latestRequestController = controller;
    this.trackRequestController(controller, this.requestControllerSequence);
    this.disposeReleasedControllersExcept(controller);
    this.notifyListeners();
    return controller;
  }

  /** 中文：标记一次请求已退出执行；最新终态控制器暂时保留供页面读取。 */
  public releaseRequestController(
    /** 中文：要结束聚合追踪的请求控制器。 */
    controller: AiTaskRequestController
  ): void {
    if (controller === this.requestController) {
      return;
    }
    const tracked = this.trackedRequestControllers.get(controller);
    if (!tracked) {
      return;
    }
    tracked.released = true;
    if (controller !== this.latestRequestController) {
      this.disposeTrackedController(controller);
    }
  }

  /** 中文：读取由公共 Store 投影出的 Live AI 状态。 */
  public getState(): AiAnswerState {
    const controller = this.latestRequestController;
    return toAiAnswerStateView(
      controller.getState(),
      controller.getPresentationSnapshot()
    );
  }

  /** 中文：只订阅低频请求生命周期，不订阅逐增量结果。 */
  public subscribe(listener: (state: AiAnswerState) => void): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** 中文：清除当前请求及其页面快照，并返回是否确有活动请求。 */
  public cancel(): boolean {
    const currentController = this.latestRequestController;
    const state = currentController.getState();
    if (state.status === 'idle') {
      return false;
    }
    currentController.reset();
    return true;
  }

  /** 中文：清除当前请求到空闲基线。 */
  public reset(): void {
    this.latestRequestController.reset();
  }

  /** 中文：把一个请求控制器接入会话门面的低频投影，不转发流式正文。 */
  private trackRequestController(
    /** 中文：需要纳入会话投影的请求控制器。 */
    controller: AiTaskRequestController,
    /** 中文：请求在当前 Live 会话中的创建顺序。 */
    sequence: number
  ): void {
    const unsubscribe = controller.subscribe(() => {
      if (this.latestRequestController === controller) {
        this.notifyListeners();
      }
    });
    this.trackedRequestControllers.set(controller, {
      sequence,
      released: false,
      unsubscribe,
    });
  }

  /** 中文：新请求建立后清理已经完成且不再是最新投影的旧控制器。 */
  private disposeReleasedControllersExcept(
    /** 中文：必须保留的当前最新请求控制器。 */
    keep: AiTaskRequestController
  ): void {
    for (const [controller, tracked] of this.trackedRequestControllers) {
      if (
        controller !== keep &&
        tracked.released &&
        controller !== this.requestController
      ) {
        this.disposeTrackedController(controller);
      }
    }
  }

  /** 中文：解除会话聚合订阅并销毁一个已完成的请求控制器。 */
  private disposeTrackedController(
    /** 中文：要从控制器池中移除的请求控制器。 */
    controller: AiTaskRequestController
  ): void {
    const tracked = this.trackedRequestControllers.get(controller);
    if (!tracked) return;
    tracked.unsubscribe();
    this.trackedRequestControllers.delete(controller);
    controller.dispose();
  }

  /** 中文：向低频状态订阅者发布当前最新请求的投影。 */
  private notifyListeners(): void {
    const state = this.getState();
    for (const listener of [...this.listeners]) {
      listener(state);
    }
  }
}
