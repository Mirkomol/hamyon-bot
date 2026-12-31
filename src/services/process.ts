import { spawn } from "node:child_process";

/** Tashqi dasturni shell'siz ishga tushiradi, `input`ni stdin orqali beradi. */
export function run(command: string, args: string[], input: Buffer, timeoutMs = 120_000): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["pipe", "pipe", "pipe"], timeout: timeoutMs });
    const out: Buffer[] = [];
    let err = "";
    child.stdout.on("data", (chunk: Buffer) => out.push(chunk));
    child.stderr.on("data", (chunk: Buffer) => (err = (err + chunk.toString()).slice(-2000)));
    child.on("error", reject);
    child.on("close", (code) =>
      code === 0 ? resolve(Buffer.concat(out)) : reject(new Error(`${command} xato bilan tugadi (${code}): ${err}`)),
    );
    child.stdin.on("error", () => {});
    child.stdin.end(input);
  });
}
