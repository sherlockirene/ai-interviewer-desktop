// STT 来源权限完整场景 Storybook 契约测试。
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import {
  NeedsAttention,
  Normal,
  SttSourcePermissionRegionsPreview,
} from '../__storybooks__/SttSourcePermissionRegions.stories';

type LayoutElementProps = {
  /** 中文：场景区域的稳定测试标识。 */
  'data-testid'?: string;
  /** 中文：区域的 React 子节点。 */
  children?: React.ReactNode;
};

describe('SttSourcePermissionRegions Storybook scene', () => {
  it('normal state contains the complete Quick Control and pending regions', () => {
    const scene = SttSourcePermissionRegionsPreview({}) as React.ReactElement<LayoutElementProps>;
    const regions = React.Children.toArray(
      scene.props.children
    ) as React.ReactElement<LayoutElementProps>[];

    expect(scene.props['data-testid']).toBe('stt-source-permission-regions');
    expect(regions).toHaveLength(2);
    expect(regions[0]?.props['data-testid']).toBe(
      'storybook-quick-controls-region'
    );
    expect(regions[1]?.props['data-testid']).toBe(
      'storybook-pending-region'
    );
  });

  it('provides a permission-attention comparison story', () => {
    const scene = SttSourcePermissionRegionsPreview({ attention: true });
    const regions = React.Children.toArray(
      scene.props.children
    ) as React.ReactElement<LayoutElementProps>[];

    expect(regions).toHaveLength(2);
    expect(Normal.args?.attention).toBe(false);
    expect(NeedsAttention.args?.attention).toBe(true);
  });
});
