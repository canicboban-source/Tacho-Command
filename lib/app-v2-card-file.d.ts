export declare const MAX_CARD_FILE_BYTES: number;
export declare function readCardFile(input: ArrayBuffer | Uint8Array): Readonly<{
  card: Readonly<Record<string, unknown>>;
  capturedAtIso: string;
}> | null;
