export type Reference = { "@id": string };
export type LinkedNode = Reference & {
  "@type": string | string[];
  [field: string]: unknown;
};
