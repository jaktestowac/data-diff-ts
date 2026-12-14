import { diff } from "./diff";
import { isDiffResult } from "./types";
import { CompareStack, inStack, isWalkableObject } from "./equal";

export type FlatDiff = Record<string, { from: unknown; to: unknown }>;

function buildPath(base: string, key: string | number): string {
  const isIndex = typeof key === "number" || /^[0-9]+$/.test(key as string);

  if (isIndex) {
    return `${base}[${key}]`;
  }

  return base ? `${base}.${key}` : key;
}

export function diffFlattened(a: Record<string, any>, b: Record<string, any>, prefix = ""): FlatDiff {
  const flat: FlatDiff = {};
  flattenInto(a, b, prefix, flat, [[a, b]]);
  return flat;
}

function flattenInto(
  a: Record<string, any>,
  b: Record<string, any>,
  prefix: string,
  flat: FlatDiff,
  stack: CompareStack,
): void {
  const nested = diff(a, b);

  for (const [key, val] of Object.entries(nested.added)) {
    flattenOneSide(val, buildPath(prefix, key), "added", flat, []);
  }

  for (const [key, val] of Object.entries(nested.removed)) {
    flattenOneSide(val, buildPath(prefix, key), "removed", flat, []);
  }

  for (const [key, val] of Object.entries(nested.changed)) {
    const path = buildPath(prefix, key);

    // Nested object or array diff (an ArrayDiffResult also matches isDiffResult): walk into it
    if (isDiffResult(val)) {
      const childA = a[key];
      const childB = b[key];
      // A pair already being flattened higher up is a circular reference; its changes are reported there
      if (!inStack(stack, childA, childB)) {
        flattenInto(childA, childB, path, flat, [...stack, [childA, childB]]);
      }
    } else {
      flat[path] = val as { from: unknown; to: unknown };
    }
  }
}

// Flattens a value that exists on one side only (added or removed) into leaf entries.
function flattenOneSide(value: unknown, path: string, side: "added" | "removed", flat: FlatDiff, seen: object[]) {
  const set = (p: string, v: unknown) => {
    flat[p] = side === "added" ? { from: undefined, to: v } : { from: v, to: undefined };
  };

  if (Array.isArray(value) && value.length > 0) {
    // Array elements are reported whole, one entry per index
    for (let i = 0; i < value.length; i++) {
      set(`${path}[${i}]`, value[i]);
    }
    return;
  }

  if (isWalkableObject(value) && Object.keys(value).length > 0 && !seen.includes(value)) {
    for (const [key, val] of Object.entries(value)) {
      flattenOneSide(val, buildPath(path, key), side, flat, [...seen, value]);
    }
    return;
  }

  // Primitives, empty objects/arrays, Date/RegExp/Map/Set and circular references are reported as one value
  set(path, value);
}
