import Joi from 'joi';

export interface EnvVars {
  NODE_ENV: 'development' | 'production' | 'test';
  PORT: number;
  DATABASE_URL: string;
  REDIS_URL: string;
  RIOT_API_KEY?: string;
  DISCORD_TOKEN?: string;
  DISCORD_GUILD_ID?: string;
  ANTHROPIC_API_KEY?: string;
}

export const envValidationSchema = Joi.object<EnvVars, true>({
  NODE_ENV: Joi.string().valid('development', 'production', 'test').default('development'),
  PORT: Joi.number().port().default(3000),
  DATABASE_URL: Joi.string()
    .uri({ scheme: ['postgresql'] })
    .required(),
  REDIS_URL: Joi.string()
    .uri({ scheme: ['redis', 'rediss'] })
    .required(),
  // Opcionais na Fase 1A; tornam-se obrigatórios nos planos 1B/1C.
  RIOT_API_KEY: Joi.string().allow('').optional(),
  DISCORD_TOKEN: Joi.string().allow('').optional(),
  DISCORD_GUILD_ID: Joi.string().allow('').optional(),
  ANTHROPIC_API_KEY: Joi.string().allow('').optional(),
});
