import { compare, hash } from 'bcryptjs';
import { IHashProvider } from '../../domain/providers/hash-provider.js';

export class BcryptHashProvider implements IHashProvider {
  async hash(value: string): Promise<string> {
    return hash(value, 12);
  }

  async compare(value: string, hashedValue: string): Promise<boolean> {
    return compare(value, hashedValue);
  }
}
