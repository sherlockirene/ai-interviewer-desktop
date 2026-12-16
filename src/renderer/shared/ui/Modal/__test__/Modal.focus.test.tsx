// @vitest-environment jsdom
// 弹窗焦点循环与触发入口恢复；使用真实 DOM 验证键盘行为。
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { Modal } from '../Modal';

const host = document.createElement('div');
let root: ReturnType<typeof createRoot>;
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  document.body.replaceChildren();
});

/** 打开真实弹窗，外部按钮模拟打开入口。 */
function openDialog(empty = false) {
  const trigger = document.createElement('button');
  document.body.append(trigger, host);
  trigger.focus();
  root = createRoot(host);
  act(() => root.render(
    <Modal isOpen title="参数" ariaLabel="参数" closeLabel="关闭"
      showHeader={false} onClose={() => {}}>
      {empty ? null : <><input aria-label="输入" /><button disabled>禁用</button><button>完成</button></>}
    </Modal>
  ));
  return trigger;
}

/** jsdom 不执行浏览器默认 Tab 跳转，只断言边界处的焦点和 preventDefault。 */
function tab(shiftKey = false) {
  const event = new KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true, cancelable: true });
  act(() => document.activeElement?.dispatchEvent(event));
  return event;
}

describe('Modal 键盘焦点', () => {
  it('正向 Tab 从最后动作返回首个可交互控件', () => {
    openDialog();
    const input = host.querySelector('input')!;
    host.querySelectorAll('button')[1].focus();
    expect(tab().defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(input);
  });
  it('反向 Tab 从初始弹窗焦点返回最后动作且跳过禁用按钮', () => {
    openDialog();
    expect(tab(true).defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(host.querySelectorAll('button')[1]);
  });
  it('没有交互控件时仍保留焦点在弹窗', () => {
    openDialog(true);
    expect(tab().defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(host.querySelector('dialog'));
  });
  it('关闭后将焦点还给原打开入口', () => {
    const trigger = openDialog();
    act(() => root.render(<Modal isOpen={false} title="参数" ariaLabel="参数" closeLabel="关闭" onClose={() => {}}>内容</Modal>));
    expect(document.activeElement).toBe(trigger);
  });
  it('焦点循环跳过隐藏祖先中的控件', () => {
    openDialog();
    const dialog = host.querySelector('dialog')!;
    const hidden = document.createElement('div');
    hidden.style.display = 'none';
    hidden.innerHTML = '<button>隐藏动作</button>';
    dialog.append(hidden);
    host.querySelectorAll('button')[1].focus();
    expect(tab().defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(host.querySelector('input'));
  });
});
