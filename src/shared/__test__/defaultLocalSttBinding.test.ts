// 默认绑定随平台选择，Mac 保持原生 Speech，Windows 使用随包模型。
import { describe, expect, it } from 'vitest';

describe('default local STT binding', () => {
  it('selects the native Mac service and packaged Windows service explicitly', async () => {
    const module = await import('../stt/defaultLocalSttBinding');
    expect(module.createDefaultLocalSttBinding('darwin')).toMatchObject({ providerId: 'macos', serviceId: 'macos-native', source: 'local' });
    expect(module.createDefaultLocalSttBinding('win32')).toMatchObject({ providerId: 'local-sherpa-onnx', serviceId: 'streaming-zipformer-zh-int8', source: 'local' });
  });
});
