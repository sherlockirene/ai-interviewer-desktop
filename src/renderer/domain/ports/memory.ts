export interface MemoryBlock {
  id: string;
  content: string;
  relevanceScore: number;
  source: 'long_term' | 'short_term';
}

export interface ShortTermMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
}

export interface MemoryConfig {
  enabled: boolean;
  longTermLimit: number;
  shortTermLimit: number;
}

export interface MemoryProviderPort {
  search(query: string, options?: { limit?: number }): Promise<MemoryBlock[]>;
  loadShortTerm(sessionId: string): Promise<ShortTermMessage[]>;
}
