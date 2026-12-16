// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  buildStructuredFieldEntries,
  buildStructuredInfoFromEntries,
  parseStructuredFieldValue,
} from '../structuredInfoSchemaHelpers';

describe('structuredInfoSchemaHelpers', () => {
  it('marks nested object fields as json draft rows', () => {
    const entries = buildStructuredFieldEntries('resume', {
      profile: {
        name: '张三',
        city: '北京',
      },
    });

    expect(entries).toEqual([
      {
        key: 'profile',
        label: 'Profile',
        kind: 'json',
        value: '{\n  "name": "张三",\n  "city": "北京"\n}',
        known: false,
        displayMode: 'paragraph',
      },
    ]);
  });

  it('keeps object structure after json edit parsing and save', () => {
    const editedValue = '{\n  "name": "张三",\n  "city": "上海"\n}';
    const parsed = parseStructuredFieldValue('json', editedValue);
    const next = buildStructuredInfoFromEntries([
      {
        key: 'profile',
        label: 'Profile',
        kind: 'json',
        known: false,
        value: parsed as string,
      },
    ]);

    expect(next).toEqual({
      profile: {
        name: '张三',
        city: '上海',
      },
    });
  });
});
