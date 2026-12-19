declare module 'mammoth' {
  export interface MammothResult<T> {
    value: T;
    messages: Array<{ type: string; message: string }>;
  }

  export interface MammothInput {
    arrayBuffer?: ArrayBuffer;
    buffer?: Buffer;
  }

  export interface MammothImage {
    contentType: string;
    read(encoding?: 'base64'): Promise<string>;
    readAsArrayBuffer(): Promise<ArrayBuffer>;
  }

  export interface MammothOptions {
    styleMap?: string | string[];
    convertImage?: (image: MammothImage) => Promise<Record<string, string>>;
  }

  export function convertToHtml(
    input: MammothInput,
    options?: MammothOptions
  ): Promise<MammothResult<string>>;

  export function extractRawText(input: MammothInput): Promise<MammothResult<string>>;

  export const images: {
    imgElement: (
      converter: (image: MammothImage) => Promise<{ src: string; alt?: string }>
    ) => (image: MammothImage) => Promise<Record<string, string>>;
  };
}
