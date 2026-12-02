export class GameError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "GameError";
    this.code = code;
  }
}

export type Failure = { ok: false; code: string; message: string };
export type Success<T> = { ok: true; data: T };
export type Result<T> = Success<T> | Failure;

export function fail(code: string, message: string): Failure {
  return { ok: false, code, message };
}

export function ok<T>(data: T): Success<T> {
  return { ok: true, data };
}
