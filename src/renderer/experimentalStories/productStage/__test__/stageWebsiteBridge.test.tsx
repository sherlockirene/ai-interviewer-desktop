// @vitest-environment jsdom
// 官网宿主只能接收当前实例的有限消息；尺寸来自真实布局。
import { renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useStageWebsiteBridge } from '../useStageWebsiteBridge';
afterEach(()=>vi.restoreAllMocks());
it('rejects other origins, old runs and unknown commands',()=>{
  vi.stubGlobal('ResizeObserver',class{observe(){}disconnect(){}});
  const explore=vi.fn();const choose=vi.fn();const post=vi.spyOn(window.parent,'postMessage').mockImplementation(()=>undefined);
  const {unmount}=renderHook(()=>useStageWebsiteBridge({embedded:true,runId:'preview-1',ready:true,expanded:false,setExpanded:vi.fn(),explore,choose}));
  expect(post).toHaveBeenCalledWith(expect.objectContaining({source:'interviewpod-marketing',type:'ready',runId:'preview-1'}),location.origin);
  const send=(origin:string,runId:string,type:string)=>window.dispatchEvent(new MessageEvent('message',{origin,source:window.parent,data:{source:'interviewpod-host',version:1,runId,type}}));
  send('https://invalid.example','preview-1','explore');send(location.origin,'old','explore');send(location.origin,'preview-1','execute');
  expect(explore).not.toHaveBeenCalled();send(location.origin,'preview-1','explore');expect(explore).toHaveBeenCalledOnce();window.dispatchEvent(new MessageEvent('message',{origin:location.origin,source:window.parent,data:{source:'interviewpod-host',version:1,runId:'preview-1',type:'chapter',step:'evidence'}}));expect(choose).toHaveBeenCalledWith('evidence');unmount();send(location.origin,'preview-1','explore');expect(explore).toHaveBeenCalledOnce();
});

it('stops the guide when the current website host dismisses exploration', () => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  const onDismiss = vi.fn();
  const setExpanded = vi.fn();
  vi.spyOn(window.parent, 'postMessage').mockImplementation(() => undefined);
  const { unmount } = renderHook(() => useStageWebsiteBridge({
    embedded: true, runId: 'preview-2', ready: true, expanded: true,
    setExpanded, explore: vi.fn(), onDismiss,
  }));
  const send = (expanded: boolean, runId = 'preview-2') => window.dispatchEvent(new MessageEvent('message', {
    origin: location.origin, source: window.parent,
    data: { source: 'interviewpod-host', version: 1, runId, type: 'fullscreen', expanded },
  }));
  send(false, 'old');
  send(true);
  expect(onDismiss).not.toHaveBeenCalled();
  send(false);
  expect(onDismiss).toHaveBeenCalledOnce();
  expect(setExpanded).toHaveBeenLastCalledWith(false);
  unmount();
});
