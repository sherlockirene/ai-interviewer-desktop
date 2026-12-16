// Node-based writer for saving audio data from preload.
import { mkdir } from 'node:fs/promises';
import { writeFile } from 'node:fs';
import { dirname } from 'node:path';

import type { AudioFileWriter } from '../../lib/audio/recording/AudioFileWriter';

export class NodeAudioFileWriter implements AudioFileWriter {
  // Writes WAV data to disk from the preload process.
  async write(path: string, data: Uint8Array) {
    await mkdir(dirname(path), { recursive: true });
    await new Promise<void>((resolve, reject) => {
      writeFile(path, data, (error) => {
        if (error) {
          reject(error);
          return;
        }
        resolve();
      });
    });
  }
}
