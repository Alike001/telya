export type Listener = {
  /** Resolves with the recording once the person stops talking, or null if nothing was said. */
  readonly done: Promise<Blob | null>;
  readonly stop: () => void;
};

/** Decide, from loudness over time, whether the person has finished speaking. */
export function createEndOfSpeech(options = { threshold: 0.018, silenceMs: 1_300, giveUpMs: 9_000, maxMs: 25_000 }) {
  let spokeAt: number | null = null;
  let lastLoud = 0;
  return (level: number, elapsed: number): "listening" | "finished" | "nothing" => {
    if (level > options.threshold) {
      spokeAt ??= elapsed;
      lastLoud = elapsed;
    }
    if (spokeAt === null) return elapsed > options.giveUpMs ? "nothing" : "listening";
    if (elapsed - lastLoud > options.silenceMs || elapsed > options.maxMs) return "finished";
    return "listening";
  };
}

/** Record one turn from the microphone. The stream is always released afterwards. */
export async function listen(onLevel: (level: number) => void): Promise<Listener> {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
    throw new Error("This browser can’t record your voice. You can type instead.");
  }
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  } catch {
    throw new Error("Telya can’t use your microphone. Allow it in your browser, or type instead.");
  }
  const context = new AudioContext();
  const analyser = context.createAnalyser();
  analyser.fftSize = 1024;
  context.createMediaStreamSource(stream).connect(analyser);
  const type = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((item) => MediaRecorder.isTypeSupported(item));
  const recorder = new MediaRecorder(stream, type ? { mimeType: type } : {});
  const chunks: Blob[] = [];
  recorder.ondataavailable = (event) => { if (event.data.size > 0) chunks.push(event.data); };

  let keep = true;
  const samples = new Float32Array(analyser.fftSize);
  const started = performance.now();
  const judge = createEndOfSpeech();
  const timer = setInterval(() => {
    analyser.getFloatTimeDomainData(samples);
    let sum = 0;
    for (const sample of samples) sum += sample * sample;
    const level = Math.sqrt(sum / samples.length);
    onLevel(Math.min(1, level * 9));
    const state = judge(level, performance.now() - started);
    if (state === "nothing") keep = false;
    if (state !== "listening" && recorder.state !== "inactive") recorder.stop();
  }, 60);
  const done = new Promise<Blob | null>((resolve) => {
    recorder.onstop = () => {
      clearInterval(timer);
      for (const track of stream.getTracks()) track.stop();
      void context.close();
      onLevel(0);
      resolve(keep && chunks.length > 0 ? new Blob(chunks, { type: (type ?? "audio/webm").split(";")[0]! }) : null);
    };
  });
  recorder.start();
  return { done, stop: () => { keep = false; if (recorder.state !== "inactive") recorder.stop(); } };
}
