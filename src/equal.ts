// Internal helpers shared by diff, diffArrays and diffFlattened (not exported from the package).

/** Pairs of values currently being compared; used to stop on circular references. */
export type CompareStack = Array<[unknown, unknown]>;

export function inStack(stack: CompareStack, a: unknown, b: unknown): boolean {
  return stack.some(([x, y]) => x === a && y === b);
}

export function hasOwn(obj: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

/** Objects compared as a single value (by content), never walked key by key. */
export function isValueObject(value: unknown): boolean {
  return value instanceof Date || value instanceof RegExp || value instanceof Map || value instanceof Set;
}

/** Plain-ish object that diff walks key by key (not null, not an array, not a Date/RegExp/Map/Set). */
export function isWalkableObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) && !isValueObject(value);
}

/** Structural equality. NaN equals NaN; Date, RegExp, Map and Set are compared by content; cycles are safe. */
export function deepEqual(a: unknown, b: unknown, stack: CompareStack = []): boolean {
  if (a === b || (a !== a && b !== b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (inStack(stack, a, b)) return true;

  if (a instanceof Date || b instanceof Date) {
    return a instanceof Date && b instanceof Date && deepEqual(a.getTime(), b.getTime());
  }
  if (a instanceof RegExp || b instanceof RegExp) {
    return a instanceof RegExp && b instanceof RegExp && String(a) === String(b);
  }

  const nextStack: CompareStack = [...stack, [a, b]];

  if (a instanceof Map || b instanceof Map) {
    if (!(a instanceof Map && b instanceof Map) || a.size !== b.size) return false;
    for (const [key, val] of a) {
      if (!b.has(key) || !deepEqual(val, b.get(key), nextStack)) return false;
    }
    return true;
  }
  if (a instanceof Set || b instanceof Set) {
    if (!(a instanceof Set && b instanceof Set) || a.size !== b.size) return false;
    for (const item of a) {
      if (b.has(item)) continue;
      let found = false;
      for (const other of b) {
        if (deepEqual(item, other, nextStack)) {
          found = true;
          break;
        }
      }
      if (!found) return false;
    }
    return true;
  }

  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (!deepEqual(a[i], b[i], nextStack)) return false;
    }
    return true;
  }

  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  for (const key of keysA) {
    if (!hasOwn(b, key)) return false;
    if (!deepEqual((a as any)[key], (b as any)[key], nextStack)) return false;
  }
  return true;
}
