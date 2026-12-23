import { PublicError } from "../domain/rejection.js";
export class Notice extends PublicError {}
export const notice = (message, code) => new Notice(message, code);
