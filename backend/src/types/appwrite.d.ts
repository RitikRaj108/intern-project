declare module 'node-appwrite' {
  export class Client {
    setEndpoint(endpoint: string): this;
    setProject(project: string): this;
    setKey(key: string): this;
  }

  export class Storage {
    constructor(client: Client);

    createFile(
      bucketId: string,
      fileId: string,
      file: any
    ): Promise<any>;

    deleteFile(
      bucketId: string,
      fileId: string
    ): Promise<void>;
  }

  export const ID: {
    unique(): string;
  };
}

declare module 'node-appwrite/file' {
  export class InputFile {
    static fromBuffer(buffer: Buffer, filename: string): any;
  }
}