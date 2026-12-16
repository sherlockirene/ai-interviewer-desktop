/** 中文：独立 Electron utility 入口，不导入主应用、STT 或账户运行时。 */
import { attachLocalTtsUtilityHost } from './ttsUtilityHost';
if (!process.parentPort) throw new Error('tts_local_parent_port_missing');
attachLocalTtsUtilityHost(process.parentPort);
