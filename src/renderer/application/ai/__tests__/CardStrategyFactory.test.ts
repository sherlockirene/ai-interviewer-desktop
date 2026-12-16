import { describe, it, expect, vi } from 'vitest';
import { CardStrategyFactoryImpl } from '../CardStrategyFactory';
import type { PersistencePort } from '../../../domain/ports/persistence';

describe('CardStrategyFactory', () => {
  it('should create InterviewCardStrategy for source=interview', () => {
    const mockPersistence = {} as PersistencePort;
    const factory = new CardStrategyFactoryImpl(mockPersistence);

    const strategy = factory.create('interview');

    expect(strategy).toBeDefined();
    expect(typeof strategy.resolveCardId).toBe('function');
  });

  it('should create ReplayCardStrategy for source=replay', () => {
    const mockPersistence = {} as PersistencePort;
    const factory = new CardStrategyFactoryImpl(mockPersistence);

    const strategy = factory.create('replay');

    expect(strategy).toBeDefined();
    expect(typeof strategy.resolveCardId).toBe('function');
  });
});
