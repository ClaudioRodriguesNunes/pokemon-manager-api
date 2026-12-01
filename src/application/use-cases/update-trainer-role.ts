import { Trainer, TrainerRole } from '../../domain/entities/trainer.js';
import { ForbiddenError } from '../../domain/errors/forbidden-error.js';
import { TrainerNotFoundError } from '../../domain/errors/trainer-not-found-error.js';
import { IAuthenticatedTrainerRepository } from '../../domain/repositories/trainer-repository.js';

export class UpdateTrainerRoleUseCase {
  constructor(
    private readonly trainerRepository: IAuthenticatedTrainerRepository,
  ) {}

  async execute(input: {
    actorId: string;
    trainerId: string;
    role: TrainerRole;
  }): Promise<Trainer> {
    if (input.actorId === input.trainerId) {
      throw new ForbiddenError('Não é permitido alterar o próprio papel.');
    }
    const [actor, target] = await Promise.all([
      this.trainerRepository.findById(input.actorId),
      this.trainerRepository.findById(input.trainerId),
    ]);
    if (!actor || !target) throw new TrainerNotFoundError();
    if (actor.role === 'USER') throw new ForbiddenError();
    if (
      actor.role === 'GYM_LEADER' &&
      (target.role === 'ADMIN' || input.role === 'ADMIN')
    ) {
      throw new ForbiddenError();
    }
    return this.trainerRepository.updateRole(input.trainerId, input.role);
  }
}
