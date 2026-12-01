import { CorsOptions } from 'cors';

export function createCorsOptions(frontendUrl: string): CorsOptions {
  return {
    origin(origin, callback) {
      if (!origin || origin === frontendUrl) return callback(null, true);
      return callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  };
}
