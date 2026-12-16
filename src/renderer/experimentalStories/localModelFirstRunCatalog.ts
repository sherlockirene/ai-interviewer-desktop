// 中文：首启模型实验使用的功能文案、资源标识和体积映射。
import { Mic, ScanText, Volume2 } from 'lucide-react';

/** 中文：Storybook 可直接进入的首启交互状态。 */
export type LocalModelFirstRunStage =
  | 'hint'
  | 'selection'
  | 'downloading'
  | 'paused'
  | 'dismissed';

/** 中文：首启可选的本地能力域。 */
export type CapabilityId = 'ocr' | 'stt' | 'tts';

/** 中文：截图识字可选的资源方案。 */
export type OcrModelId = 'ppocr' | 'tesseract';

export interface CapabilityOption {
  /** 中文：本地能力域，仅用于实验中的选择状态。 */
  id: CapabilityId;
  /** 中文：用户可理解的用途名称。 */
  name: string;
  /** 中文：说明下载后的实际用途。 */
  description: string;
  /** 中文：该能力对应的资源和下载体积。 */
  modelName: string;
  sizeMiB: number;
  /** 中文：用途图标，不代表模型架构。 */
  icon: typeof ScanText;
}

/** 中文：所有首启提示和选择界面共用的一份文案。 */
export const LOCAL_MODEL_FIRST_RUN_COPY = {
  firstRunNotification:
    '本地模型可免费下载并离线运行。选择想使用的功能后即可下载，完成后可在设置中启用。',
  choose: '查看可选功能',
  later: '稍后',
  dialogTitle: '选择需要下载的本地模型',
  dialogDescription: '免费下载，支持离线运行。下载完成后，可在设置中选择启用。',
  local: '本机运行',
  ocr: '截图识字',
  stt: '语音转文字',
  tts: '题目朗读',
  ocrDescription: '把截图里的题目转换成可编辑文字。',
  sttDescription: '把说出的回答转换成可编辑文字。',
  ttsDescription: '复习和考试时，自动读出当前题目。',
  ppocr: 'PP-OCRv6 Small',
  tesseract: 'Tesseract',
  model: '模型',
  sherpa: 'Sherpa Zipformer',
  kokoro: 'Kokoro',
  download: '下载所选模型',
  selected: '已选',
  localProgress: '本地模型',
  downloading: '正在下载 PP-OCRv6 Small',
  paused: '下载已暂停',
  pause: '暂停',
  resume: '继续',
  cancel: '取消下载',
} as const;

/** 中文：按用户用途展示首启可选项，资源名称退居次级。 */
export const LOCAL_MODEL_FIRST_RUN_CAPABILITIES: readonly CapabilityOption[] = [
  {
    id: 'ocr',
    name: LOCAL_MODEL_FIRST_RUN_COPY.ocr,
    description: LOCAL_MODEL_FIRST_RUN_COPY.ocrDescription,
    modelName: LOCAL_MODEL_FIRST_RUN_COPY.ppocr,
    sizeMiB: 29.7,
    icon: ScanText,
  },
  {
    id: 'stt',
    name: LOCAL_MODEL_FIRST_RUN_COPY.stt,
    description: LOCAL_MODEL_FIRST_RUN_COPY.sttDescription,
    modelName: LOCAL_MODEL_FIRST_RUN_COPY.sherpa,
    sizeMiB: 160,
    icon: Mic,
  },
  {
    id: 'tts',
    name: LOCAL_MODEL_FIRST_RUN_COPY.tts,
    description: LOCAL_MODEL_FIRST_RUN_COPY.ttsDescription,
    modelName: LOCAL_MODEL_FIRST_RUN_COPY.kokoro,
    sizeMiB: 406.9,
    icon: Volume2,
  },
];

const TESSERACT_SIZE_MIB = 7.3;

/** 中文：计算预计下载量；截图识字只统计当前选定的引擎。 */
export function getSelectedLocalModelSizeMiB(
  selected: readonly CapabilityId[],
  ocrModel: OcrModelId
) {
  let total = 0;
  for (const capability of LOCAL_MODEL_FIRST_RUN_CAPABILITIES) {
    if (!selected.includes(capability.id)) continue;
    total +=
      capability.id === 'ocr' && ocrModel === 'tesseract'
        ? TESSERACT_SIZE_MIB
        : capability.sizeMiB;
  }
  return total;
}

/** 中文：把实验中的资源体积统一格式化为一位小数。 */
export function formatLocalModelSizeMiB(sizeMiB: number) {
  return `${sizeMiB.toFixed(1)} MiB`;
}

/** 中文：当前两种截图识字引擎的资源体积。 */
export const TESSERACT_SIZE_MIB_VALUE = TESSERACT_SIZE_MIB;
