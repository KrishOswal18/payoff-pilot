import 'dotenv/config';
import { z } from 'zod';

// Every setting comes from environment variables (see server/.env.example).
// They are checked once at startup, so a typo fails loudly here instead of later.
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5050),
  MONGO_URI: z
    .string()
    .regex(/^mongodb(\+srv)?:\/\//, 'must start with mongodb:// or mongodb+srv://')
    .default('mongodb://127.0.0.1:27017/payoff-pilot'),
  JWT_SECRET: z.string({ error: 'is missing' }).min(16, 'must be at least 16 characters long'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  CLIENT_URL: z.url('must be a full URL like http://localhost:5173').default('http://localhost:5173'),
  // Login and register attempts allowed per IP address every 15 minutes
  AUTH_RATE_LIMIT: z.coerce.number().int().positive().default(20),
});

// Returns the settings, or throws one readable error listing every problem.
export function parseEnv(source) {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues.map((issue) => `  ${issue.path.join('.')} ${issue.message}`);
    throw new Error(`Invalid environment settings:\n${problems.join('\n')}`);
  }
  const vars = result.data;
  return {
    nodeEnv: vars.NODE_ENV,
    port: vars.PORT,
    mongoUri: vars.MONGO_URI,
    jwtSecret: vars.JWT_SECRET,
    jwtExpiresIn: vars.JWT_EXPIRES_IN,
    clientUrl: vars.CLIENT_URL,
    authRateLimit: vars.AUTH_RATE_LIMIT,
  };
}

let loaded;
try {
  loaded = parseEnv(process.env);
} catch (err) {
  console.error(err.message);
  console.error('Copy server/.env.example to server/.env and fill it in.');
  process.exit(1);
}

export const env = loaded;
