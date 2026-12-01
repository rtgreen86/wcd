export default class Model {
  encryptionSupported: boolean = false;
  encryptionKey: string | null = null;
  fsKey: string | null = null;
  data: string | null = null;
  sessionTokens = new Set<string>();
}
