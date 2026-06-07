import * as Speech from 'expo-speech';

export async function speakVoiceResponse(text: string): Promise<void> {
  try {
    // Stop any in-progress speech before starting new one.
    const speaking = await Speech.isSpeakingAsync();
    if (speaking) {
      await Speech.stop();
    }
    await new Promise<void>((resolve) => {
      Speech.speak(text, {
        language: 'en-US',
        rate: 1.0,
        onDone: resolve,
        onError: () => resolve(),
        onStopped: resolve,
      });
    });
  } catch {
    // TTS failure must not surface to the user or affect capture state.
  }
}
