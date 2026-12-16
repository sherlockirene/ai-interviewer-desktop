// 无 DOM 环境的渲染契约：关闭的窗口弹层不能访问浏览器全局对象。
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Modal } from '../Modal';

describe('Modal 服务端边界', () => {
  it('关闭的 window 弹层不解析 DOM 挂载点', () => {
    expect(renderToString(
      <Modal isOpen={false} mountScope="window" title="账户"
        ariaLabel="账户" closeLabel="关闭" onClose={() => undefined}>
        内容
      </Modal>
    )).toBe('');
  });
});
