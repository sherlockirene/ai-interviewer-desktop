/** 中文：模型资源只按内容摘要新增，匹配已存在对象时跳过，冲突绝不覆盖。 */
export interface LocalModelUploadObject {
  /** 中文：模型专属不可变OSS路径，不使用应用release/feed前缀。 */
  key: string;
  /** 中文：本机已核验的资源文件。 */
  path: string;
  /** 中文：上传前已核验的内容摘要。 */
  sha256: string;
}
/** 中文：测试可注入对象存储，写入凭据只留在CLI进程。 */
export const uploadModelObjects = async (
  files: readonly LocalModelUploadObject[],
  port: {
    /** 中文：返回对象摘要，null表示不存在。 */
    head: (file: LocalModelUploadObject) => Promise<{ sha256?: string } | null>;
    /** 中文：仅对不存在的不可变对象执行上传。 */
    put: (file: LocalModelUploadObject) => Promise<unknown>;
  }
): Promise<void> => {
  let next = 0;
  // 中文：有界并发仅限上传IO，不并行运行测试。
  await Promise.all(
    Array.from({ length: 3 }, async () => {
      while (next < files.length) {
        const file = files[next++];
        const remote = await port.head(file);
        if (remote) {
          if (remote.sha256 !== file.sha256)
            throw new Error('local_model_remote_conflict');
          continue;
        }
        await port.put(file);
      }
    })
  );
};
