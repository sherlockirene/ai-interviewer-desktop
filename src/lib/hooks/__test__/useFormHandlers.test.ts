// TDD Tests for useFormHandlers hook
// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import * as React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';

import { useFormHandlers, type FormHandlers } from '../useFormHandlers';

const mountedRoots: ReturnType<typeof createRoot>[] = [];

interface TestForm {
  name: string;
  email: string;
}

interface RenderOptions {
  initialValues: TestForm;
  onSubmit: (values: TestForm) => void | Promise<void>;
  validate?: (values: TestForm) => Partial<Record<keyof TestForm, string>>;
}

const renderHookProbe = (options: RenderOptions) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  mountedRoots.push(root);

  const snapshots: FormHandlers<TestForm>[] = [];

  function Probe() {
    const state = useFormHandlers(options.initialValues, options.onSubmit, options.validate);
    snapshots.push(state);
    return null;
  }

  act(() => {
    root.render(React.createElement(Probe));
  });

  return { snapshots };
};

afterEach(() => {
  for (const root of mountedRoots.splice(0)) {
    act(() => {
      root.unmount();
    });
  }
  document.body.innerHTML = '';
});

describe('useFormHandlers', () => {
  it('initializes with initial values', () => {
    const { snapshots } = renderHookProbe({
      initialValues: { name: '', email: '' },
      onSubmit: vi.fn(),
    });

    expect(snapshots[0].values).toEqual({ name: '', email: '' });
    expect(snapshots[0].errors).toEqual({});
  });

  it('updates value on handleChange', () => {
    const { snapshots } = renderHookProbe({
      initialValues: { name: '', email: '' },
      onSubmit: vi.fn(),
    });

    act(() => {
      snapshots[snapshots.length - 1].handleChange('name', 'John');
    });

    expect(snapshots[snapshots.length - 1].values.name).toBe('John');
  });

  it('clears error on handleChange', () => {
    const validate = () => ({ name: 'Required' });
    const { snapshots } = renderHookProbe({
      initialValues: { name: '', email: '' },
      onSubmit: vi.fn(),
      validate,
    });

    act(() => {
      snapshots[snapshots.length - 1].handleSubmit();
    });

    expect(snapshots[snapshots.length - 1].errors.name).toBe('Required');

    act(() => {
      snapshots[snapshots.length - 1].handleChange('name', 'John');
    });

    expect(snapshots[snapshots.length - 1].errors.name).toBeUndefined();
  });

  it('calls onSubmit when validation passes', () => {
    const onSubmit = vi.fn();
    const { snapshots } = renderHookProbe({
      initialValues: { name: 'John', email: '' },
      onSubmit,
    });

    act(() => {
      snapshots[snapshots.length - 1].handleSubmit();
    });

    expect(onSubmit).toHaveBeenCalledWith({ name: 'John', email: '' });
  });

  it('does not call onSubmit when validation fails', () => {
    const onSubmit = vi.fn();
    const validate = () => ({ name: 'Required' });
    const { snapshots } = renderHookProbe({
      initialValues: { name: '', email: '' },
      onSubmit,
      validate,
    });

    act(() => {
      snapshots[snapshots.length - 1].handleSubmit();
    });

    expect(onSubmit).not.toHaveBeenCalled();
    expect(snapshots[snapshots.length - 1].errors.name).toBe('Required');
  });
});
