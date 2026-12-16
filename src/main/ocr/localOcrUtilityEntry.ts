/** 中文：独立 OCR 推理进程，不装配应用、账户或下载服务。 */
import { attachLocalOcrUtilityHost } from './localOcrUtilityHost';
if (!process.parentPort) throw new Error('ocr_local_parent_port_missing');
attachLocalOcrUtilityHost(process.parentPort);
