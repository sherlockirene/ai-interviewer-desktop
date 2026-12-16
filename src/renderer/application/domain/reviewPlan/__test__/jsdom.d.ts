declare module 'jsdom' {
  export interface JSDOMOptions {
    runScripts?: 'dangerously' | 'outside-only' | 'none';
    beforeParse?: (window: Window & typeof globalThis) => void;
    url?: string;
  }
  export class JSDOM {
    readonly window: Window & typeof globalThis;
    constructor(html: string, options?: JSDOMOptions);
  }
}
