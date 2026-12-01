import { z } from 'zod';

const passwordSchema = z
  .string()
  .min(8, 'Senha deve ter pelo menos 8 caracteres.')
  .max(128, 'Senha deve ter no máximo 128 caracteres.');

export const registerSchema = z
  .object({
    name: z.string().trim().min(1, 'Nome deve ser uma string não vazia.'),
    age: z.number().int().positive('Idade deve ser um inteiro positivo.'),
    city: z.string().trim().min(1, 'Cidade deve ser uma string não vazia.'),
    email: z.string().trim().email('E-mail deve ser válido.'),
    password: passwordSchema,
    role: z.unknown().optional(),
  })
  .strict();

export const loginSchema = z
  .object({
    email: z.string().trim().email('E-mail deve ser válido.'),
    password: passwordSchema,
  })
  .strict();
