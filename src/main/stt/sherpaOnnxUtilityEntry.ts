// 独立 Electron utility 入口，不加载应用、数据库或其他主进程服务。
import { attachSherpaOnnxUtilityHost } from './sherpaOnnxUtilityHost';

if (!process.parentPort) throw new Error('local_stt_parent_port_missing');
attachSherpaOnnxUtilityHost(process.parentPort);
