import { Request, Response } from 'express';
import { CapturePokemonUseCase } from '../../../application/use-cases/capture-pokemon.js';
import { ReleasePokemonCaptureUseCase } from '../../../application/use-cases/release-pokemon-capture.js';

export class AuthenticatedTeamController {
  constructor(
    private readonly capturePokemonUseCase: CapturePokemonUseCase,
    private readonly releasePokemonCaptureUseCase: ReleasePokemonCaptureUseCase,
  ) {}

  async capture(req: Request, res: Response): Promise<Response> {
    const { name } = res.locals.validated.body as { name: string };
    const capture = await this.capturePokemonUseCase.execute({
      trainerId: req.auth!.trainerId,
      pokemonName: name,
    });
    return res.status(201).json({ success: true, data: capture });
  }

  async release(req: Request, res: Response): Promise<Response> {
    const { captureId } = res.locals.validated.params as { captureId: string };
    const capture = await this.releasePokemonCaptureUseCase.execute({
      trainerId: req.auth!.trainerId,
      captureId,
    });
    return res.status(200).json({ success: true, data: capture });
  }
}
