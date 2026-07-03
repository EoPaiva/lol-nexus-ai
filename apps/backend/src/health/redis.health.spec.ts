import { HealthCheckError } from '@nestjs/terminus';
import Redis from 'ioredis';
import { RedisHealthIndicator } from './redis.health';

describe('RedisHealthIndicator', () => {
  const makeIndicator = (ping: jest.Mock): RedisHealthIndicator =>
    new RedisHealthIndicator({ ping } as unknown as Redis);

  it('reporta up quando o ping responde PONG', async () => {
    const indicator = makeIndicator(jest.fn().mockResolvedValue('PONG'));
    const result = await indicator.isHealthy('redis');
    expect(result.redis.status).toBe('up');
  });

  it('lança HealthCheckError quando o ping responde algo inesperado', async () => {
    const indicator = makeIndicator(jest.fn().mockResolvedValue('PANG'));
    await expect(indicator.isHealthy('redis')).rejects.toThrow(HealthCheckError);
  });

  it('lança HealthCheckError quando o ping rejeita', async () => {
    const indicator = makeIndicator(jest.fn().mockRejectedValue(new Error('conexão perdida')));
    await expect(indicator.isHealthy('redis')).rejects.toThrow(HealthCheckError);
  });

  it('não cria um client novo — usa o injetado', async () => {
    const ping = jest.fn().mockResolvedValue('PONG');
    const indicator = makeIndicator(ping);
    await indicator.isHealthy('redis');
    expect(ping).toHaveBeenCalledTimes(1);
  });
});
