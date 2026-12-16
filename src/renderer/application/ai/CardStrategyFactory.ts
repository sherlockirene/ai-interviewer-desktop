import type { PersistencePort } from '../../domain/ports/persistence';
import type { CardStrategy } from './strategies';
import { InterviewCardStrategy, ReplayCardStrategy } from './strategies';

export type { CardStrategy };
export { InterviewCardStrategy, ReplayCardStrategy };

export interface CardStrategyFactory {
  create(source: 'interview' | 'replay'): CardStrategy;
}

export class CardStrategyFactoryImpl implements CardStrategyFactory {
  constructor(private persistence: PersistencePort) {}

  create(source: 'interview' | 'replay'): CardStrategy {
    switch (source) {
      case 'interview':
        return new InterviewCardStrategy(this.persistence);
      case 'replay':
        return new ReplayCardStrategy(this.persistence);
      default:
        throw new Error(`Unknown source: ${source}`);
    }
  }
}
