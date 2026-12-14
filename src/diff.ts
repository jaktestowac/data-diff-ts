import { DiffResult } from "./types";
import { diffArrays } from "./diffArrays";
import { CompareStack, deepEqual, hasOwn, inStack, isWalkableObject } from "./equal";

function hasChanges(result: DiffResult): boolean {
  return (
    Object.keys(result.added).length > 0 ||
    Object.keys(result.removed).length > 0 ||
    Object.keys(result.changed).length > 0
  );
}

export function diff(objA: Record<string, any>, objB: Record<string, any>): DiffResult {
  return diffObjects(objA, objB, [[objA, objB]]);
}

function diffObjects(objA: Record<string, any>, objB: Record<string, any>, stack: CompareStack): DiffResult {
  const result: DiffResult = {
    added: {},
    removed: {},
    changed: {},
    unchanged: {},
  };

  const allKeys = new Set([...Object.keys(objA), ...Object.keys(objB)]);

  for (const key of allKeys) {
    const valA = objA[key];
    const valB = objB[key];

    if (!hasOwn(objA, key)) {
      result.added[key] = valB;
    } else if (!hasOwn(objB, key)) {
      result.removed[key] = valA;
    } else if (valA === valB || inStack(stack, valA, valB)) {
      // Same reference, or a pair already being compared higher up (circular reference)
      result.unchanged[key] = valA;
    } else if (isWalkableObject(valA) && isWalkableObject(valB)) {
      const nested = diffObjects(valA, valB, [...stack, [valA, valB]]);
      if (hasChanges(nested)) {
        result.changed[key] = nested;
      } else {
        result.unchanged[key] = valA;
      }
    } else if (Array.isArray(valA) && Array.isArray(valB)) {
      const arrayResult = diffArrays(valA, valB, { deep: true });
      if (arrayResult.added.length > 0 || arrayResult.removed.length > 0 || arrayResult.changed.length > 0) {
        result.changed[key] = arrayResult;
      } else {
        result.unchanged[key] = valA;
      }
    } else if (deepEqual(valA, valB)) {
      // NaN vs NaN, equal Date/RegExp/Map/Set instances
      result.unchanged[key] = valA;
    } else {
      result.changed[key] = { from: valA, to: valB };
    }
  }

  // If there are no changes, additions, or removals, return an all-empty result
  if (!hasChanges(result)) {
    return {
      added: {},
      removed: {},
      changed: {},
      unchanged: {},
    };
  }

  return result;
}
