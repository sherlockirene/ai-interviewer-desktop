export const toMonoFloat32 = (
	pcm: Int16Array,
	channels: number
): Float32Array => {
	if (channels <= 1) {
		const mono = new Float32Array(pcm.length);
		for (let index = 0; index < pcm.length; index += 1) {
			mono[index] = Math.max(-1, Math.min(1, pcm[index] / 32768));
		}
		return mono;
	}

	const frames = Math.floor(pcm.length / channels);
	const mono = new Float32Array(frames);
	for (let frame = 0; frame < frames; frame += 1) {
		let sum = 0;
		for (let channel = 0; channel < channels; channel += 1) {
			sum += pcm[frame * channels + channel] ?? 0;
		}
		mono[frame] = Math.max(-1, Math.min(1, sum / channels / 32768));
	}
	return mono;
};
