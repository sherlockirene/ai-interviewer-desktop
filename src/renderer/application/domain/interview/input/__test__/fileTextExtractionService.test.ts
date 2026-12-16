// Tests for file text extraction routing, decoding, and timeout handling.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { extractFileText } from '../fileTextExtractionService';

const createDeps = () => {
  return {
    parsePdf: vi.fn(async () => 'parsed pdf'),
    parseDocx: vi.fn(async () => 'parsed docx'),
    ocrImage: vi.fn(async () => 'ocr text'),
  };
};

describe('fileTextExtractionService', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('decodes txt and md text directly', async () => {
    const deps = createDeps();

    const txtResult = await extractFileText(
      {
        filename: 'notes.txt',
        mime: 'application/octet-stream',
        buffer: new Uint8Array([104, 101, 108, 108, 111]),
      },
      deps
    );
    const mdResult = await extractFileText(
      {
        filename: 'readme.md',
        mime: 'text/markdown',
        buffer: new Uint8Array([35, 32, 104, 101, 108, 108, 111]),
      },
      deps
    );

    expect(txtResult).toEqual({ text: 'hello' });
    expect(mdResult).toEqual({ text: '# hello' });
    expect(deps.parsePdf).not.toHaveBeenCalled();
    expect(deps.parseDocx).not.toHaveBeenCalled();
    expect(deps.ocrImage).not.toHaveBeenCalled();
  });

  it('routes pdf and docx files through injected parsers', async () => {
    const deps = createDeps();

    await expect(
      extractFileText(
        {
          filename: 'slides.pdf',
          mime: 'application/pdf',
          buffer: new Uint8Array([1, 2, 3]),
        },
        deps
      )
    ).resolves.toEqual({ text: 'parsed pdf' });

    await expect(
      extractFileText(
        {
          filename: 'brief.docx',
          mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          buffer: new Uint8Array([4, 5, 6]),
        },
        deps
      )
    ).resolves.toEqual({ text: 'parsed docx' });

    expect(deps.parsePdf).toHaveBeenCalledTimes(1);
    expect(deps.parsePdf).toHaveBeenCalledWith(new Uint8Array([1, 2, 3]));
    expect(deps.parseDocx).toHaveBeenCalledTimes(1);
    expect(deps.parseDocx).toHaveBeenCalledWith(new Uint8Array([4, 5, 6]));
    expect(deps.ocrImage).not.toHaveBeenCalled();
  });

  it('routes png, jpg, and jpeg files through OCR', async () => {
    const deps = createDeps();

    await expect(
      extractFileText(
        {
          filename: 'screen.png',
          mime: 'image/png',
          buffer: new Uint8Array([7, 8, 9]),
        },
        deps
      )
    ).resolves.toEqual({ text: 'ocr text' });

    await expect(
      extractFileText(
        {
          filename: 'photo.jpg',
          mime: 'image/jpeg',
          buffer: new Uint8Array([10, 11, 12]),
        },
        deps
      )
    ).resolves.toEqual({ text: 'ocr text' });

    await expect(
      extractFileText(
        {
          filename: 'scan.jpeg',
          mime: 'application/octet-stream',
          buffer: new Uint8Array([13, 14, 15]),
        },
        deps
      )
    ).resolves.toEqual({ text: 'ocr text' });

    expect(deps.parsePdf).not.toHaveBeenCalled();
    expect(deps.parseDocx).not.toHaveBeenCalled();
    expect(deps.ocrImage).toHaveBeenCalledTimes(3);
    expect(deps.ocrImage).toHaveBeenNthCalledWith(
      1,
      new Uint8Array([7, 8, 9]),
      'image/png'
    );
    expect(deps.ocrImage).toHaveBeenNthCalledWith(
      2,
      new Uint8Array([10, 11, 12]),
      'image/jpeg'
    );
    expect(deps.ocrImage).toHaveBeenNthCalledWith(
      3,
      new Uint8Array([13, 14, 15]),
      'application/octet-stream'
    );
  });

  it('rejects unsupported file formats with input_unsupported_format', async () => {
    const deps = createDeps();

    await expect(
      extractFileText(
        {
          filename: 'table.csv',
          mime: 'text/csv',
          buffer: new Uint8Array([16, 17, 18]),
        },
        deps
      )
    ).rejects.toMatchObject({
      code: 'input_unsupported_format',
    });
  });

  it('rejects slow extraction with input_extraction_timeout', async () => {
    vi.useFakeTimers();
    const deps = {
      parsePdf: vi.fn(async () => 'parsed pdf'),
      parseDocx: vi.fn(async () => 'parsed docx'),
      ocrImage: vi.fn(
        () => new Promise<string>(() => {
          // Intentionally pending.
        })
      ),
      timeoutMs: 1,
    };

    const result = extractFileText(
      {
        filename: 'screen.png',
        mime: 'image/png',
        buffer: new Uint8Array([19, 20, 21]),
      },
      deps
    );
    const assertion = expect(result).rejects.toMatchObject({
      code: 'input_extraction_timeout',
    });

    await vi.advanceTimersByTimeAsync(1);

    await assertion;
  });
});
