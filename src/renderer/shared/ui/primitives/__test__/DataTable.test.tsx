// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { DataTable, type ColumnDef } from '../DataTable';

interface TestItem {
  id: string;
  name: string;
  value: number;
}

describe('DataTable', () => {
  const createContainer = () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    return container;
  };

  const cleanup = (container: HTMLDivElement, root: ReturnType<typeof createRoot>) => {
    act(() => {
      root.unmount();
    });
    document.body.removeChild(container);
  };

  it('should render table with data and columns', () => {
    const container = createContainer();
    const root = createRoot(container);

    const data: TestItem[] = [
      { id: '1', name: 'Item 1', value: 100 },
      { id: '2', name: 'Item 2', value: 200 },
    ];

    const columns: ColumnDef<TestItem>[] = [
      { key: 'name', header: 'Name' },
      { key: 'value', header: 'Value' },
    ];

    act(() => {
      root.render(<DataTable data={data} columns={columns} />);
    });

    // Check headers
    expect(container.textContent).toContain('Name');
    expect(container.textContent).toContain('Value');

    // Check data
    expect(container.textContent).toContain('Item 1');
    expect(container.textContent).toContain('Item 2');
    expect(container.textContent).toContain('100');
    expect(container.textContent).toContain('200');

    cleanup(container, root);
  });

  it('should return null for empty data', () => {
    const container = createContainer();
    const root = createRoot(container);

    const columns: ColumnDef<TestItem>[] = [
      { key: 'name', header: 'Name' },
    ];

    act(() => {
      root.render(<DataTable data={[]} columns={columns} />);
    });

    const table = container.querySelector('table');
    expect(table).toBeNull();

    cleanup(container, root);
  });

  it('should use custom render function for columns', () => {
    const container = createContainer();
    const root = createRoot(container);

    const data: TestItem[] = [
      { id: '1', name: 'Item 1', value: 100 },
    ];

    const columns: ColumnDef<TestItem>[] = [
      { key: 'name', header: 'Name' },
      {
        key: 'value',
        header: 'Value',
        render: (item: TestItem) => `Custom: ${item.value}`,
      },
    ];

    act(() => {
      root.render(<DataTable data={data} columns={columns} />);
    });

    expect(container.textContent).toContain('Custom: 100');

    cleanup(container, root);
  });

  it('should have data-data-table attribute', () => {
    const container = createContainer();
    const root = createRoot(container);

    const data: TestItem[] = [{ id: '1', name: 'Item 1', value: 100 }];
    const columns: ColumnDef<TestItem>[] = [{ key: 'name', header: 'Name' }];

    act(() => {
      root.render(<DataTable data={data} columns={columns} />);
    });

    const table = container.querySelector('[data-data-table]');
    expect(table).toBeTruthy();

    cleanup(container, root);
  });

  it('should render a soft-surface header without a hard border', () => {
    const container = createContainer();
    const root = createRoot(container);

    const data: TestItem[] = [{ id: '1', name: 'Item 1', value: 100 }];
    const columns: ColumnDef<TestItem>[] = [{ key: 'name', header: 'Name' }];

    act(() => {
      root.render(<DataTable data={data} columns={columns} />);
    });

    const thead = container.querySelector('thead');
    expect(thead).toBeTruthy();
    expect(thead?.className).toContain('bg-');
    expect(thead?.classList.contains('border-b')).toBe(false);

    cleanup(container, root);
  });

  it('should apply custom className', () => {
    const container = createContainer();
    const root = createRoot(container);

    const data: TestItem[] = [{ id: '1', name: 'Item 1', value: 100 }];
    const columns: ColumnDef<TestItem>[] = [{ key: 'name', header: 'Name' }];

    act(() => {
      root.render(<DataTable data={data} columns={columns} className="custom-table-class" />);
    });

    const table = container.querySelector('table');
    expect(table?.classList.contains('custom-table-class')).toBe(true);

    cleanup(container, root);
  });

  it('should render multiple rows', () => {
    const container = createContainer();
    const root = createRoot(container);

    const data: TestItem[] = [
      { id: '1', name: 'First', value: 100 },
      { id: '2', name: 'Second', value: 200 },
      { id: '3', name: 'Third', value: 300 },
    ];

    const columns: ColumnDef<TestItem>[] = [
      { key: 'name', header: 'Name' },
      { key: 'value', header: 'Value' },
    ];

    act(() => {
      root.render(<DataTable data={data} columns={columns} />);
    });

    const tbody = container.querySelector('tbody');
    expect(tbody?.children.length).toBe(3);

    cleanup(container, root);
  });

  it('should constrain horizontal overflow within table container', () => {
    const container = createContainer();
    const root = createRoot(container);

    const data: TestItem[] = [
      {
        id: '1',
        name: 'extremely-long-token-without-breaks-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx',
        value: 100,
      },
    ];
    const columns: ColumnDef<TestItem>[] = [
      { key: 'name', header: 'Name' },
      { key: 'value', header: 'Value' },
    ];

    act(() => {
      root.render(<DataTable data={data} columns={columns} />);
    });

    const wrapper = container.querySelector('[data-data-table-container]');
    expect(wrapper).toBeTruthy();
    expect(wrapper?.className).toContain('overflow-x-auto');

    const cell = container.querySelector('tbody td');
    expect(cell?.className).toContain('break-words');

    cleanup(container, root);
  });

  it('renders nested values without object string coercion', () => {
    const container = createContainer();
    const root = createRoot(container);
    const data = [
      {
        id: '1',
        goals: ['学习内存优化', '掌握数据类型选择'],
        detail: { level: '基础', status: '待补齐' },
      },
    ];

    act(() => {
      root.render(
        <DataTable
          data={data}
          columns={[{ key: 'goals', header: '目标' }, { key: 'detail', header: '详情' }]}
        />
      );
    });

    expect(container.textContent).toContain('学习内存优化');
    expect(container.textContent).toContain('level: 基础');
    expect(container.textContent).not.toContain('[object Object]');

    cleanup(container, root);
  });
});
