import { PublicError } from "../failure.js";
export class Notice extends PublicError {}
export const notice = (message, code, status) =>
  new Notice(message, code, status);
