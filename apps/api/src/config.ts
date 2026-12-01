import { resolve } from 'node:path';
import { config } from 'dotenv';

config({
  path: process.env.DOTENV_CONFIG_PATH || [
    resolve(__dirname, '../.env'),
    resolve(__dirname, '../../../.env'),
  ],
  quiet: true,
});

export function requireEnvironment(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`A variável de ambiente ${name} é obrigatória.`);
  return value;
}
