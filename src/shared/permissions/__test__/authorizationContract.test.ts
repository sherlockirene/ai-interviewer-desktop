import { describe, expect, it } from 'vitest';
import { createPermissionObservation } from '../authorizationContract';

describe('createPermissionObservation', () => {
  it('保留原始状态、有效能力、证据和用户动作', () => {
    expect(
      createPermissionObservation({
        /** 中文：权限中心使用的稳定权限标识；screen 对应系统音频所需的屏幕权限。 */
        permissionId: 'screen',
        /** 中文：操作系统返回的原始授权状态。 */
        rawStatus: 'granted',
        /** 中文：结合实际能力探针确认后的有效能力状态。 */
        effectiveStatus: 'available',
        /** 中文：本次状态由实际采集能力探针证明。 */
        evidence: 'active_probe',
        /** 中文：当前状态下用户无需继续操作。 */
        action: 'none',
        /** 中文：测试固定检测时间，便于结果稳定比较。 */
        checkedAt: 123,
      })
    ).toEqual({
      permissionId: 'screen',
      rawStatus: 'granted',
      effectiveStatus: 'available',
      evidence: 'active_probe',
      action: 'none',
      checkedAt: 123,
    });
  });
});
