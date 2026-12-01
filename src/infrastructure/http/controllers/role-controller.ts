import { Request, Response } from 'express';
import { UpdateTrainerRoleUseCase } from '../../../application/use-cases/update-trainer-role.js';
import { TrainerRole } from '../../../domain/entities/trainer.js';

export class RoleController {
  constructor(
    private readonly updateTrainerRoleUseCase: UpdateTrainerRoleUseCase,
  ) {}

  async update(req: Request, res: Response): Promise<Response> {
    const { trainerId } = res.locals.validated.params as { trainerId: string };
    const { role } = res.locals.validated.body as { role: TrainerRole };
    const trainer = await this.updateTrainerRoleUseCase.execute({
      actorId: req.auth!.trainerId,
      trainerId,
      role,
    });
    return res.status(200).json({ success: true, data: trainer.toJSON() });
  }
}
