/** 中文：三个安装器共用的本地运行库清单，明确排除大模型。 */
export const LOCAL_MODEL_RUNTIME_RESOURCES = ['local-stt', 'local-tts'].map(
  name => ({
    from: `resources/${name}`,
    to: name,
    filter: ['runtime/**/*', 'manifest.json'],
  })
);
