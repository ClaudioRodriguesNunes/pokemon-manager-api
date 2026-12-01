import { UpdateTrainerRoleUseCase } from '../../application/use-cases/update-trainer-role.js';
import { PrismaTrainerRepository } from '../../infrastructure/database/prisma/prisma-trainer-repository.js';
import { RoleController } from '../../infrastructure/http/controllers/role-controller.js';

export function makeRoleController(): RoleController {
  return new RoleController(
    new UpdateTrainerRoleUseCase(new PrismaTrainerRepository()),
  );
}
