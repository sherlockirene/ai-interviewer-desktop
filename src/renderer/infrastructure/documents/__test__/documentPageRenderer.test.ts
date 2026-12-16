// 中文：只替换 PDF/画布 IO，验证按需渲染、有界尺寸与释放顺序。
import { describe, expect, it, vi } from 'vitest';
import { createDocumentPageRenderer } from '../documentPageRenderer';

const input = (name = 'resume.pdf') => ({
  name,
  mimeType: name.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg',
  bytes: new Uint8Array([1, 2, 3]),
});

const dependencies = () => {
  const render = vi.fn(() => ({ promise: Promise.resolve() }));
  const cleanup = vi.fn();
  const page = {
    getViewport: vi.fn(({ scale }: { scale: number }) => ({
      width: 2000 * scale,
      height: 4000 * scale,
      scale,
    })),
    render,
    cleanup,
  };
  const destroy = vi.fn(async () => undefined);
  const getPage = vi.fn(async () => page);
  const loadPdf = vi.fn(async () => ({ numPages: 3, getPage, destroy }));
  const context = { fillRect: vi.fn(), fillStyle: '' };
  const canvas = vi.fn((width: number, height: number) => ({
    width,
    height,
    getContext: vi.fn(() => context),
    convertToBlob: vi.fn(async () => new Blob(['png'], { type: 'image/png' })),
  }));
  const normalizeImage = vi.fn(async () => ({
    image: new Uint8Array([9]),
    format: 'image/png' as const,
    width: 800,
    height: 1000,
    source: 'file' as const,
  }));
  return { loadPdf, canvas, normalizeImage, getPage, destroy, render, cleanup };
};

describe('文档页面的按需渲染', () => {
  it('延迟打开同一 PDF，有界渲染指定页且不保存全部位图', async () => {
    const io = dependencies();
    const renderer = createDocumentPageRenderer(io);
    await renderer.setInput(input());
    expect(io.loadPdf).not.toHaveBeenCalled();
    const first = await renderer.renderPage(2);
    const second = await renderer.renderPage(3);
    expect(io.loadPdf).toHaveBeenCalledTimes(1);
    expect(io.getPage.mock.calls).toEqual([[2], [3]]);
    expect(first).toMatchObject({ format: 'image/png', source: 'document' });
    expect(first.width).toBeLessThanOrEqual(3072);
    expect(first.height).toBeLessThanOrEqual(3072);
    expect(first.width * first.height).toBeLessThanOrEqual(8_000_000);
    expect(second.image).toEqual(new Uint8Array(await new Blob(['png']).arrayBuffer()));
    expect(io.render).toHaveBeenCalledTimes(2);
    expect(io.cleanup).toHaveBeenCalledTimes(2);
    for (const result of io.canvas.mock.results) {
      expect(result.value.width).toBe(0);
      expect(result.value.height).toBe(0);
    }
    await renderer.dispose();
    expect(io.destroy).toHaveBeenCalledTimes(1);
  });

  it('图像沿用公共方向归一化，保留文件来源', async () => {
    const io = dependencies();
    const renderer = createDocumentPageRenderer(io);
    const image = input('resume.jpg');
    await renderer.setInput(image);
    expect(await renderer.renderPage(1)).toMatchObject({ source: 'file', width: 800 });
    expect(io.normalizeImage).toHaveBeenCalledWith(image.bytes, 'image/jpeg');
    expect(io.loadPdf).not.toHaveBeenCalled();
    await renderer.dispose();
  });

  it('替换输入销毁旧 PDF；越界页不调用 PDF 页面解码', async () => {
    const io = dependencies();
    const renderer = createDocumentPageRenderer(io);
    await renderer.setInput(input());
    await renderer.renderPage(1);
    await expect(renderer.renderPage(4)).rejects.toMatchObject({ reason: 'document_page_limit_exceeded' });
    expect(io.getPage).toHaveBeenCalledTimes(1);
    await renderer.setInput(input('new.jpg'));
    expect(io.destroy).toHaveBeenCalledTimes(1);
    await renderer.dispose();
  });

  it('渲染失败仍清理当前页和大画布，不回传库内部错误', async () => {
    const io = dependencies();
    io.render.mockImplementationOnce(() => ({ promise: Promise.reject(new Error('private content')) }));
    const renderer = createDocumentPageRenderer(io);
    await renderer.setInput(input());
    await expect(renderer.renderPage(1)).rejects.toMatchObject({ reason: 'document_corrupted' });
    expect(io.cleanup).toHaveBeenCalledTimes(1);
    expect(io.canvas.mock.results[0].value.width).toBe(0);
    await renderer.dispose();
  });
});
