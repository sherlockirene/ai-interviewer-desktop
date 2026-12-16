# 自动提问人工验收音频

这些文件由 macOS Tingting 语音合成，格式为 16 kHz、单声道 PCM WAV。它们适合重复验证停顿和轮次，不代表真实会议环境；最终验收还需要真人说话、设备回声和环境噪音。

| 音频 | 内容与预期 |
| --- | --- |
| `01-one-question.wav` | 一道完整问题，语音后保留静音；期望生成一条问题。 |
| `02-short-pause.wav` | 同一道问题的两部分中间停顿 0.8 秒；期望仍是一条完整问题。 |
| `03-two-questions.wav` | 两道问题中间停顿 4 秒；期望分别处理两条问题。 |
| `04-late-supplement.wav` | 问题后停顿 2.8 秒再补充；用于观察识别或 AI 进行期间的续说，不预设一定能凭静音准确判断语义。 |
| `05-silence.wav` | 纯静音；不应产生问题或 AI 请求。 |

预期文本：

- 第一题：请介绍一下你最近参与的项目，并说明你负责了哪些工作。
- 短停顿：请介绍一下你最近参与的项目，重点说说你负责的工作和遇到的困难。
- 第二题：如果线上服务突然变慢，你会怎样排查？
- 补充：另外，请具体说明你如何验证自己的判断。

使用时在应用中选择能接收播放声音的对方音频来源，开启对应 STT；通过系统音频或虚拟音频设备播放 WAV。是否需要虚拟设备取决于操作系统和当前采集配置。不要把扬声器播放等同于隔离的对方音轨；测试混音和真人声音时应单独记录设备配置。

`generate-fixtures.sh` 可在已安装 Tingting 语音和 FFmpeg 的 macOS 上重新生成这些样本。

## Server Mock 自动全链路验收

`automaticQuestionAliyunMock.integration.test.ts` 会使用 `03-two-questions.wav` 验证两道题、并发 AI Mock、用量报告和结算。它只允许连接本机 API，并要求服务端将阿里云 Mock 指向本机 DashScope Mock；测试账户必须是隔离测试库中的 Pro 账户，因为测试期间会同时保留 STT 会话和两条 AI 请求。

在 `interviewer_back` 的隔离 `auto_question_test` 数据库与本机 Mock 服务运行时，从前端仓库执行：

```sh
RUN_LOCAL_MOCK_ACCEPTANCE=1 \
LOCAL_MOCK_API_URL=http://127.0.0.1:18788 \
LOCAL_MOCK_TEST_EMAIL=<隔离Pro测试账户> \
LOCAL_MOCK_TEST_PASSWORD=<隔离测试账户密码> \
pnpm exec vitest run src/renderer/features/replay/actions/__test__/automaticQuestionAliyunMock.integration.test.ts
```

测试在创建 STT 会话前验证账户套餐；Free 账户会快速失败，不会留下未结算的 STT reserve。发生测试断言失败时，会停止 Mock STT 会话并恢复 Fetch spy。这个自动验收覆盖的是本地 WAV 注入和 Server Mock 链路，不替代桌面窗口、麦克风和真实环境噪音验收。

## Mac 本地 Sherpa 模型验收

在已部署 `local-sherpa-onnx` 模型的 Apple Silicon Mac 上，从前端仓库运行：

```sh
RUN_LOCAL_SHERPA_ACCEPTANCE=1 \
pnpm exec vitest run src/main/stt/__test__/sherpaOnnxLocalWav.integration.test.ts --no-file-parallelism --maxWorkers=1
```

测试通过应用主进程的 Sherpa 服务和离线中文模型识别 `03-two-questions.wav`，不连接 API。默认读取 `~/Library/Application Support/ai-interviewer/local-models/local-sherpa-onnx/<模型版本>`；模型放在其他位置时，可设置 `LOCAL_SHERPA_MODEL_ROOT` 指向模型版本目录。该测试不覆盖桌面音频采集。
