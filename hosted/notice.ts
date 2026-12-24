import { PublicError } from "../domain/rejection.ts";
export class Notice extends PublicError {}
export const notice = (message: string, code?: string) =>
  new Notice(message, code);
