export class Notice extends Error {}
export const notice = (message) => new Notice(message);
