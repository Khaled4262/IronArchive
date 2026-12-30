/** Removes keys set to undefined, in place, so clearing a field really clears it. */
export function prune<T extends object>(row: T): T {
  for (const key of Object.keys(row)) {
    if (row[key as keyof T] === undefined) Reflect.deleteProperty(row, key);
  }
  return row;
}
