import { createApp } from './app.js';
import { parseEnvironment } from '../infrastructure/config/env.js';

const environment = parseEnvironment(process.env);
const app = createApp();

app.listen(environment.PORT, '0.0.0.0', () => {
  console.log(`Servidor rodando na porta ${environment.PORT}`);
});
