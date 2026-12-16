/** 中文：PP-OCR 输入张量和 CTC 解码；协议细节不进入截图业务。 */
export const toChw = (
  /** 中文：Sharp 解码后的交错 RGB 字节。 */ pixels: Uint8Array,
  /** 中文：当前输入宽度。 */ width: number,
  /** 中文：当前输入高度。 */ height: number,
  /** 中文：官方各通道均值。 */ mean: readonly number[],
  /** 中文：官方各通道标准差。 */ std: readonly number[]
): Float32Array => {
  const plane = width * height;
  if (pixels.length !== plane * 3) throw new Error('ocr_image_invalid');
  const output = new Float32Array(plane * 3);
  for (let i = 0; i < plane; i++)
    for (let channel = 0; channel < 3; channel++)
      output[channel * plane + i] =
        (pixels[i * 3 + 2 - channel] / 255 - mean[channel]) / std[channel];
  return output;
};
export const decodeCtc = (
  /** 中文：模型输出的 CTC 概率张量。 */ data: Float32Array,
  /** 中文：单行输出 [1, time, classes]，行批次固定为 1。 */ dims: readonly number[],
  /** 中文：与该版本权重匹配的字符字典，不含 blank 和空格。 */ dictionary: readonly string[]
): { text: string; confidence: number } => {
  const classes = dictionary.length + 2;
  if (
    dims.length !== 3 ||
    dims[0] !== 1 ||
    dims[2] !== classes ||
    data.length !== dims[1] * classes
  )
    throw new Error('ocr_dictionary_mismatch');
  let previous = -1;
  let text = '';
  let confidence = 0;
  let count = 0;
  for (let step = 0; step < dims[1]; step++) {
    let best = 0;
    let score = -Infinity;
    for (let id = 0; id < classes; id++) {
      const value = data[step * classes + id];
      if (!Number.isFinite(value)) throw new Error('ocr_output_invalid');
      if (value > score) {
        best = id;
        score = value;
      }
    }
    if (best !== 0 && best !== previous) {
      text += best === classes - 1 ? ' ' : dictionary[best - 1];
      confidence += score;
      count++;
    }
    previous = best;
  }
  return { text, confidence: count ? confidence / count : 0 };
};
