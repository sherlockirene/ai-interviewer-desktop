export type ScreenshotPreview = {
  id: string; // temporary ID
  dataUrl: string; // base64 preview
  imageData: Uint8Array; // raw data
  format: string;
};

export const captureScreenshotForPreview = async (
  captureFn: () => Promise<{ image: Uint8Array; format: string }>
): Promise<ScreenshotPreview> => {
  const screenshot = await captureFn();
  const base64 = Buffer.from(screenshot.image).toString('base64');
  const dataUrl = `data:${screenshot.format};base64,${base64}`;

  return {
    id: `preview-${Date.now()}`,
    dataUrl,
    imageData: screenshot.image,
    format: screenshot.format,
  };
};

export const saveScreenshotAndGetUrl = async (
  sessionId: string,
  preview: ScreenshotPreview
): Promise<string> => {
  const { filename } = await window.App.screenshot.save(
    sessionId,
    preview.imageData,
    preview.format
  );
  return `app://screenshots/${sessionId}/${filename}`;
};
