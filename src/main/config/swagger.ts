import { readFileSync } from 'fs';
import path from 'path';

import type { Express } from 'express';
import swaggerUi from 'swagger-ui-express';

const swaggerOutputPath = path.resolve(__dirname, 'swagger-output.json');

const swaggerDocument = JSON.parse(readFileSync(swaggerOutputPath, 'utf-8'));
const swaggerSetup = swaggerUi.setup(swaggerDocument);

export function setupSwagger(app: Express): void {
  app.get('/api/docs', swaggerSetup);
  app.use('/api/docs', swaggerUi.serve, swaggerSetup);
  app.use('/api', swaggerUi.serve);
}
