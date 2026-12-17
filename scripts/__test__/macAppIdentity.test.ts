import { describe, expect, it } from 'vitest';

import { resolveMacAppIdentifier } from '../macAppIdentity';

describe('macOS app identity', () => {
  it('derives the Bundle ID from the same package metadata as electron-builder', () => {
    expect(
      resolveMacAppIdentifier({
        /** 中文：package.json 中的应用名称。 */
        packageName: 'ai-interviewer',
        /** 中文：package.json 中的作者名称。 */
        authorName: 'Dalton Menezes',
      })
    ).toBe('com.dalton-menezes.ai-interviewer');
  });
});

it('matches the packaged SimpleLoop identifier for the localized author', () => {
  expect(
    resolveMacAppIdentifier({
      packageName: 'ai-interviewer',
      authorName: '面试舱（SimpleLoop）',
    })
  ).toBe('com.simpleloop.ai-interviewer');
});
