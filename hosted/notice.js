import { PublicError } from "../domain/rejection.ts";
export class Notice extends PublicError {}
export const notice = (message, code) => new Notice(message, code);
