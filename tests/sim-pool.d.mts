export function runInPool<T, R>(
  entryPath: string,
  exportName: string,
  tasks: readonly T[],
  concurrency?: number,
): Promise<R[]>;
