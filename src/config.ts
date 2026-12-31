import { z } from "zod";

const schema = z.object({
  BOT_TOKEN: z.string().min(10, "BOT_TOKEN kiritilmagan"),
  OWNER_ID: z
    .string()
    .regex(/^\d*$/, "OWNER_ID faqat raqam bo'lishi kerak")
    .default("")
    .transform((value) => (value ? Number(value) : undefined)),
  TZ_NAME: z.string().default("Asia/Tashkent"),
  DATA_DIR: z.string().default("./data"),
  MODELS_DIR: z.string().default("./models"),
  ASR_BIN: z.string().default("hamyon-asr"),
  /** Bajarilgan amal xabarlari necha soniyadan keyin o'chadi; 0 — o'chmaydi. */
  AUTO_DELETE_SECONDS: z.coerce.number().int().min(0).max(3600).default(5),
  CHART_THEME: z.enum(["dark", "light"]).default("dark"),
  ASR_LANG: z.string().default("uz-Latn"),
});

export type Config = z.infer<typeof schema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const result = schema.safeParse(env);
  if (!result.success) {
    const problems = result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Sozlamalar xato (.env faylini tekshiring):\n${problems}`);
  }
  return result.data;
}
