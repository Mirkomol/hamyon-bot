/** Matndagi maxfiy qiymatni yashiradi. */
export function redact(text: string, secret: string): string {
  return secret ? text.split(secret).join("***") : text;
}
