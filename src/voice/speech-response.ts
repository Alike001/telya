export class SpeechOutputUnavailableError extends Error {
  constructor(message = "Speech output is unavailable in this browser") {
    super(message);
    this.name = "SpeechOutputUnavailableError";
  }
}

const MAX_SPOKEN_RESPONSE_LENGTH = 900;

/** Speak a short response locally with the browser's built-in speech engine. */
export function speakResponse(
  text: string,
  options: { readonly voiceName?: string; readonly rate?: number } = {},
  speech: SpeechSynthesis | undefined = globalThis.speechSynthesis,
): Promise<void> {
  const response = text.trim();
  if (
    !response ||
    response.length > MAX_SPOKEN_RESPONSE_LENGTH ||
    typeof SpeechSynthesisUtterance === "undefined" ||
    !speech
  ) {
    return Promise.reject(new SpeechOutputUnavailableError());
  }

  return new Promise((resolve, reject) => {
    const utterance = new SpeechSynthesisUtterance(response);
    const voice = speech.getVoices().find((candidate) => candidate.name === options.voiceName);
    if (voice) utterance.voice = voice;
    utterance.lang = voice?.lang ?? "en-US";
    utterance.rate = options.rate ?? 1;
    // Some engines never fire onend; a conversation must not hang on them.
    const limit = setTimeout(() => { speech.cancel(); resolve(); }, 4_000 + response.length * 110);
    utterance.onend = () => { clearTimeout(limit); resolve(); };
    utterance.onerror = (event) => {
      clearTimeout(limit);
      if (event.error === "interrupted" || event.error === "canceled") resolve();
      else reject(new SpeechOutputUnavailableError());
    };
    speech.cancel();
    speech.speak(utterance);
  });
}

/** Stop the current utterance when the user interrupts or navigates away. */
export function stopSpeechResponse(
  speech: SpeechSynthesis | undefined = globalThis.speechSynthesis,
): void {
  speech?.cancel();
}
