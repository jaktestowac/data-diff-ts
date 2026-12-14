import { ArrayDiffResult } from "./types";
import { deepEqual } from "./equal";

/**
 * Compares two arrays index by index. Elements are compared structurally (objects by content, NaN equals NaN,
 * Date/RegExp/Map/Set by value). The `deep` option is kept for compatibility; comparison is always structural.
 */
export function diffArrays<T>(a: T[], b: T[], options?: { deep?: boolean }): ArrayDiffResult<T> {
  const result: ArrayDiffResult<T> = {
    added: [],
    removed: [],
    unchanged: [],
    changed: [],
  };

  // First, handle items at same indices
  const minLength = Math.min(a.length, b.length);

  for (let i = 0; i < minLength; i++) {
    const valA = a[i];
    const valB = b[i];

    if (deepEqual(valA, valB)) {
      result.unchanged.push(valA);
    } else {
      result.changed.push({ index: i, from: valA, to: valB });
    }
  }

  // Then handle additions (items present in b but not in a)
  for (let i = a.length; i < b.length; i++) {
    result.added.push(b[i]);
  }

  // Then handle removals (items present in a but not in b)
  for (let i = b.length; i < a.length; i++) {
    result.removed.push(a[i]);
  }

  return result;
}
