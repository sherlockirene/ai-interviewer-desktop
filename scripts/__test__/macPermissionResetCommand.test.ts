import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

type PackageManifest = {
  /** 中文：项目 package.json 中可执行的脚本集合。 */
  scripts?: Record<string, string>;
};

describe('macOS permission reset command', () => {
  it('只清理 ai-interviewer 的麦克风、语音识别和屏幕录制权限', () => {
    const packageJson = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), 'package.json'), 'utf8')
    ) as PackageManifest;

    expect(packageJson.scripts?.['clean:mac:permission']).toBe(
      'tccutil reset Microphone com.dalton-menezes.ai-interviewer && ' +
        'tccutil reset SpeechRecognition com.dalton-menezes.ai-interviewer && ' +
        'tccutil reset ScreenCapture com.dalton-menezes.ai-interviewer'
    );
  });
});
