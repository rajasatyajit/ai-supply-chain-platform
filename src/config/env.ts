import { z } from 'zod';

const envSchema = z.object({
  // AI / Ollama
  OLLAMA_BASE_URL: z.string().default('http://localhost:11434/v1'),
  DEFAULT_MODEL: z.string().default('gemma4:e4b'),
  FAST_MODEL: z.string().default('gemma4:e4b'),

  // Swarm config
  MAX_SWARM_ITERATIONS: z.coerce.number().int().min(1).max(10).default(5),
  QUALITY_THRESHOLD: z.coerce.number().min(0).max(1).default(0.75),

  // Auth
  NEXTAUTH_SECRET: z.string().min(32).optional(),
  NEXTAUTH_URL: z.string().url().optional(),

  // Database
  DATABASE_URL: z.string().optional(),

  // Razorpay
  RAZORPAY_KEY_ID: z.string().optional(),
  RAZORPAY_KEY_SECRET: z.string().optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional(),

  // PayPal
  PAYPAL_CLIENT_ID: z.string().optional(),
  PAYPAL_CLIENT_SECRET: z.string().optional(),
  PAYPAL_WEBHOOK_ID: z.string().optional(),

  // App
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  APP_URL: z.string().default('http://localhost:3000'),
});

export type Env = z.infer<typeof envSchema>;

let cachedEnv: Env | null = null;

export function getEnv(): Env {
  if (cachedEnv) return cachedEnv;
  cachedEnv = envSchema.parse(process.env);
  return cachedEnv;
}
