import { envValidationSchema } from './env.validation';

describe('envValidationSchema', () => {
  const validEnv = {
    DATABASE_URL: 'postgresql://nexus:nexus@localhost:5432/nexus',
    REDIS_URL: 'redis://localhost:6379',
  };

  it('rejeita ambiente sem DATABASE_URL', () => {
    const { error } = envValidationSchema.validate({ REDIS_URL: validEnv.REDIS_URL });
    expect(error?.message).toContain('DATABASE_URL');
  });

  it('rejeita DATABASE_URL que não seja postgresql', () => {
    const { error } = envValidationSchema.validate({
      ...validEnv,
      DATABASE_URL: 'mysql://localhost:3306/nexus',
    });
    expect(error?.message).toContain('DATABASE_URL');
  });

  it('rejeita NODE_ENV inválido', () => {
    const { error } = envValidationSchema.validate({ ...validEnv, NODE_ENV: 'staging' });
    expect(error?.message).toContain('NODE_ENV');
  });

  it('aplica defaults de NODE_ENV e PORT', () => {
    const { value, error } = envValidationSchema.validate(validEnv);
    expect(error).toBeUndefined();
    expect(value.NODE_ENV).toBe('development');
    expect(value.PORT).toBe(3000);
  });

  it('rejeita REDIS_URL que não seja redis/rediss', () => {
    const { error } = envValidationSchema.validate({
      ...validEnv,
      REDIS_URL: 'http://localhost:6379',
    });
    expect(error?.message).toContain('REDIS_URL');
  });
});
