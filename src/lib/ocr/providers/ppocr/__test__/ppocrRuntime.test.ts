/** 中文：真实图像预处理与后处理，共用可替换的原生推理端口。 */
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { expect, it, vi } from 'vitest';
it('recognizes one detected line with single-line batches and releases sessions', async () => {
  const module = await import('../createPpocrRuntime').catch(() => null);
  expect(module?.createPpocrRuntime).toBeTypeOf('function');
  const root = await mkdtemp(join(tmpdir(),'ppocr-'));
  try {
    await writeFile(join(root,'ppocrv6_dict.txt'),'甲\n乙\n');
    const probabilities = new Float32Array(64*64);
    for(let y=20;y<35;y++) for(let x=10;x<50;x++) probabilities[y*64+x]=.9;
    const release = vi.fn(async()=>{});
    const run = vi.fn(async (feeds:Record<string,{dims:readonly number[]}>) => {
      expect(feeds.input.dims[0]).toBe(1);
      expect(feeds.input.dims[1]).toBe(3);
      return {output:{data:new Float32Array([0,1,0,0,0,0,1,0]),dims:[1,2,4]}};
    });
    const createSession = vi.fn(async (path:string)=>({inputNames:['input'],outputNames:['output'],release,
      run:path.includes('det-') ? async()=>({output:{data:probabilities,dims:[1,1,64,64]}}) : run}));
    const runtime = await module!.createPpocrRuntime(root,{createSession});
    const image = await sharp({create:{width:64,height:64,channels:3,background:'#ffffff'}}).png().toBuffer();
    const result = await runtime.recognize({image,format:'image/png',width:64,height:64,source:'region'});
    expect(result.text).toBe('甲乙');
    expect(result.blocks).toHaveLength(1);
    expect(run).toHaveBeenCalledTimes(1);
    await runtime.dispose();
    expect(release).toHaveBeenCalledTimes(2);
  } finally {await rm(root,{recursive:true,force:true});}
});
