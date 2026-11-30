// Structural subsets of the File System Access API. No DOM lib is needed:
// real browser handles satisfy these, and so does the test FakeDirectoryHandle.

export type PermissionStateLike = 'granted' | 'denied' | 'prompt';

export interface FileLike extends Blob {
  name: string;
  lastModified: number;
}

export interface WritableLike {
  write(data: Blob | Uint8Array): Promise<void>;
  close(): Promise<void>;
  abort?(): Promise<void>;
}

export interface FileHandleLike {
  kind: 'file';
  name: string;
  getFile(): Promise<FileLike>;
  createWritable(): Promise<WritableLike>;
}

export interface DirHandleLike {
  kind: 'directory';
  name: string;
  getDirectoryHandle(name: string, o?: { create?: boolean }): Promise<DirHandleLike>;
  getFileHandle(name: string, o?: { create?: boolean }): Promise<FileHandleLike>;
  removeEntry(name: string, o?: { recursive?: boolean }): Promise<void>;
  entries(): AsyncIterable<[string, DirHandleLike | FileHandleLike]>;
  queryPermission(d?: { mode: 'read' | 'readwrite' }): Promise<PermissionStateLike>;
  requestPermission(d?: { mode: 'read' | 'readwrite' }): Promise<PermissionStateLike>;
}
