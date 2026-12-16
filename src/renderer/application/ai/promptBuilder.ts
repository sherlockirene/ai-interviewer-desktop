import type {
  PromptAssembly,
  UnifiedAiRequestInput,
} from '../../domain/ai/contracts';
import type { MemoryProviderPort } from '../../domain/ports/memory';
import type { ConfigPort } from '../../domain/ports/config';

interface PromptBuildConfig {
  question: string;
  evidence?: UnifiedAiRequestInput['evidence'];
  memoryConfig: { enabled: boolean; longTermLimit: number; shortTermLimit: number };
  interviewContext: { enabled: boolean; promptContext?: string };
  source: 'interview' | 'replay';
}

export class PromptBuilder {
  constructor(
    private memoryProvider: MemoryProviderPort,
    private config: ConfigPort
  ) {}

  async build(config: PromptBuildConfig): Promise<PromptAssembly> {
    const [longTerm, shortTerm] = await Promise.all([
      config.memoryConfig.enabled
        ? this.memoryProvider.search(config.question, { limit: config.memoryConfig.longTermLimit })
        : Promise.resolve([]),
      config.memoryConfig.enabled
        ? this.memoryProvider.loadShortTerm('current-session')
        : Promise.resolve([]),
    ]);

    return {
      system: {
        baseInstruction: await this.loadBaseInstruction(),
        interviewContext: config.interviewContext.enabled
          ? { resumeInfo: config.interviewContext.promptContext }
          : undefined,
      },
      memory: { longTerm, shortTerm },
      query: {
        text: config.question,
        evidence: config.evidence,
      },
      metadata: {
        source: config.source,
        timestamp: Date.now(),
        memoryStats: {
          longTermCount: longTerm.length,
          shortTermCount: shortTerm.length,
        },
      },
    };
  }

  private async loadBaseInstruction(): Promise<string> {
    return 'You are an AI interview assistant...';
  }
}
