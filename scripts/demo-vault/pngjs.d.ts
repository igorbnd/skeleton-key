// Minimal typing for the parts of pngjs the demo-vault generator uses (avoids an extra @types dependency).
declare module 'pngjs' {
  export class PNG {
    constructor(options: { width: number; height: number });
    data: Uint8Array;
    static sync: { write(png: PNG): Uint8Array };
  }
}
