// Abstract writer to persist recorded audio.
export type AudioFileWriter = {
  write: (path: string, data: Uint8Array) => Promise<void>;
};
