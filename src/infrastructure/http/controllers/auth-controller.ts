import { Request, Response } from 'express';
import {
  LoginDTO,
  RegisterTrainerDTO,
} from '../../../application/dtos/auth-dto.js';
import { LoginTrainerUseCase } from '../../../application/use-cases/login-trainer.js';
import { RegisterTrainerUseCase } from '../../../application/use-cases/register-trainer.js';

export class AuthController {
  constructor(
    private readonly registerTrainerUseCase: RegisterTrainerUseCase,
    private readonly loginTrainerUseCase: LoginTrainerUseCase,
  ) {}

  async register(_req: Request, res: Response): Promise<Response> {
    const input = res.locals.validated.body as RegisterTrainerDTO;
    const data = await this.registerTrainerUseCase.execute(input);
    return res.status(201).json({ success: true, data });
  }

  async login(_req: Request, res: Response): Promise<Response> {
    const input = res.locals.validated.body as LoginDTO;
    const data = await this.loginTrainerUseCase.execute(input);
    return res.status(200).json({ success: true, data });
  }
}
