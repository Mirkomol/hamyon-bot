import { join } from "node:path";
import { run } from "./process.js";

/** Telegram ovozli xabarini TinyASR yordamida shu qurilmaning o'zida matnga o'giradi. */
export class SpeechService {
  constructor(private readonly options: { bin: string; modelsDir: string; lang: string }) {}

  async transcribe(audio: Buffer): Promise<string> {
    const pcm = await run(
      "ffmpeg",
      ["-nostdin", "-loglevel", "error", "-i", "pipe:0", "-t", "120", "-f", "f32le", "-ac", "1", "-ar", "16000", "pipe:1"],
      audio,
    );
    const { bin, modelsDir, lang } = this.options;
    const text = await run(bin, [join(modelsDir, "uz.tzf"), join(modelsDir, "silero_vad.onnx"), lang], pcm);
    return text.toString("utf8").trim();
  }
}
