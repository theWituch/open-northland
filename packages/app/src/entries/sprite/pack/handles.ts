/**
 * The File System Access handles the editor reads and writes a pack through. Chromium alone lets a page
 * write into a picked folder, so the DOM typings lack the permission and listing calls.
 */

export interface FileHandle {
  readonly kind: 'file';
  readonly name: string;
  getFile(): Promise<Blob>;
  /** Writes go to a copy that replaces the file on `close`. */
  createWritable(options: { readonly mode: 'exclusive' }): Promise<FileWriter>;
}

export interface FileWriter {
  write(data: Uint8Array): Promise<void>;
  close(): Promise<void>;
  abort(): Promise<void>;
}

export interface DirectoryHandle {
  readonly kind: 'directory';
  readonly name: string;
  values(): AsyncIterable<FileHandle | DirectoryHandle>;
  /** Absent on the browser's private folders, which need no asking. */
  queryPermission?(options: { readonly mode: 'readwrite' }): Promise<PermissionState>;
  requestPermission?(options: { readonly mode: 'readwrite' }): Promise<PermissionState>;
}
