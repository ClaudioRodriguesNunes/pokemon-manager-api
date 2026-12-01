import { DomainValidationError } from '../errors/validation-error.js';

export const TRAINER_ROLES = ['USER', 'GYM_LEADER', 'ADMIN'] as const;
export type TrainerRole = (typeof TRAINER_ROLES)[number];

export interface TrainerProps {
  id: string;
  name: string;
  age: number;
  city: string;
  email: string;
  passwordHash?: string | null;
  role?: TrainerRole;
}

export type CreateTrainerProps = Omit<TrainerProps, 'id'>;
export type TrainerPublicProps = Omit<TrainerProps, 'passwordHash' | 'role'>;

export class Trainer {
  public readonly id: string;
  public readonly name: string;
  public readonly age: number;
  public readonly city: string;
  public readonly email: string;
  public readonly passwordHash: string | null;
  public readonly role: TrainerRole;

  constructor(props: TrainerProps) {
    this.validateText(props.name, 'Nome');
    this.validateAge(props.age);
    this.validateText(props.city, 'Cidade');
    this.validateText(props.email, 'E-mail');
    if (props.role !== undefined && !TRAINER_ROLES.includes(props.role)) {
      throw new DomainValidationError('Papel de Treinador inválido.');
    }

    this.id = props.id;
    this.name = props.name;
    this.age = props.age;
    this.city = props.city;
    this.email = props.email;
    this.passwordHash = props.passwordHash ?? null;
    this.role = props.role ?? 'USER';
  }

  private validateText(value: string, field: string): void {
    if (typeof value !== 'string' || value.trim() === '') {
      throw new DomainValidationError(
        `${field} deve ser uma string não vazia.`,
      );
    }
  }

  private validateAge(value: number): void {
    if (!Number.isInteger(value) || value <= 0) {
      throw new DomainValidationError(
        'Idade deve ser um número inteiro maior que zero.',
      );
    }
  }

  public toJSON(): TrainerPublicProps {
    return {
      id: this.id,
      name: this.name,
      age: this.age,
      city: this.city,
      email: this.email,
    };
  }
}
