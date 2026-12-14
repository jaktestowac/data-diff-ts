import { describe, test, expect } from "vitest";
import { diff, diffArrays, diffFlattened, smartDiff } from "../src/index";
import type { DiffResult, FlatDiff } from "../src/index";

describe("diff: unchanged nested objects are reported as unchanged, not changed", () => {
  test("equal nested object next to a changed key", () => {
    const result = diff({ meta: { x: 1 }, n: 1 }, { meta: { x: 1 }, n: 2 }) as DiffResult;
    expect(result.changed).toEqual({ n: { from: 1, to: 2 } });
    expect(result.unchanged).toEqual({ meta: { x: 1 } });
  });

  test("two empty objects next to a changed key", () => {
    const result = diff({ e: {}, n: 1 }, { e: {}, n: 2 }) as DiffResult;
    expect(result.changed).toEqual({ n: { from: 1, to: 2 } });
    expect(result.unchanged).toEqual({ e: {} });
  });
});

describe("Date / RegExp / Map / Set are compared by value", () => {
  test("diff detects a changed Date", () => {
    const a = { d: new Date("2023-01-01") };
    const b = { d: new Date("2023-02-01") };
    const result = diff(a, b) as DiffResult;
    expect(result.changed).toEqual({ d: { from: a.d, to: b.d } });
  });

  test("diff treats equal Dates (different instances) as unchanged", () => {
    const result = diff({ d: new Date(0), n: 1 }, { d: new Date(0), n: 2 }) as DiffResult;
    expect(result.unchanged).toEqual({ d: new Date(0) });
    expect(Object.keys(result.changed)).toEqual(["n"]);
  });

  test("diff detects changed RegExp, Map and Set", () => {
    const a = { r: /a/g, m: new Map([["k", 1]]), s: new Set([1]) };
    const b = { r: /b/g, m: new Map([["k", 2]]), s: new Set([2]) };
    const result = diff(a, b) as DiffResult;
    expect(Object.keys(result.changed).sort()).toEqual(["m", "r", "s"]);
    expect(result.changed.m).toEqual({ from: a.m, to: b.m });
  });

  test("diff: Date replaced by a plain object is a change", () => {
    const result = diff({ d: new Date(0) }, { d: {} }) as DiffResult;
    expect(result.changed).toEqual({ d: { from: new Date(0), to: {} } });
  });

  test("flattened diff reports a changed Date", () => {
    const a = { user: { createdAt: new Date("2023-01-01") } };
    const b = { user: { createdAt: new Date("2023-02-01") } };
    expect(smartDiff(a, b, { flatten: true })).toEqual({
      "user.createdAt": { from: a.user.createdAt, to: b.user.createdAt },
    });
  });

  test("diffArrays (deep and default) detects changed Dates and Maps", () => {
    const a = [new Date(0), new Map([["k", 1]])];
    const b = [new Date(1), new Map([["k", 2]])];
    for (const opts of [undefined, { deep: true }]) {
      const result = diffArrays<unknown>(a, b, opts);
      expect(result.changed.map((c) => c.index)).toEqual([0, 1]);
    }
  });
});

describe("NaN equals NaN", () => {
  test("diff", () => {
    const result = diff({ n: NaN, x: 1 }, { n: NaN, x: 2 }) as DiffResult;
    expect(result.unchanged).toEqual({ n: NaN });
    expect(Object.keys(result.changed)).toEqual(["x"]);
  });

  test("diffArrays", () => {
    expect(diffArrays([NaN], [NaN])).toEqual({ added: [], removed: [], changed: [], unchanged: [NaN] });
  });

  test("flattened diff", () => {
    expect(diffFlattened({ n: NaN }, { n: NaN })).toEqual({});
  });
});

describe("diffArrays default mode compares objects structurally (no JSON.stringify quirks)", () => {
  test("key order does not matter", () => {
    const result = diffArrays([{ a: 1, b: 2 }], [{ b: 2, a: 1 }]);
    expect(result.changed).toEqual([]);
  });

  test("NaN inside an object is not equal to null", () => {
    const result = diffArrays([{ v: NaN }], [{ v: null }]);
    expect(result.changed).toEqual([{ index: 0, from: { v: NaN }, to: { v: null } }]);
  });

  test("a Date is not equal to its ISO string inside an object", () => {
    const result = diffArrays<object>([{ d: new Date(0) }], [{ d: new Date(0).toISOString() }]);
    expect(result.changed).toHaveLength(1);
  });

  test("missing key vs key set to undefined is a change", () => {
    const result = diffArrays<object>([{}], [{ v: undefined }]);
    expect(result.changed).toHaveLength(1);
  });
});

describe("inherited (prototype) keys are not treated as present", () => {
  test("key named like an Object.prototype member is added, not changed", () => {
    const result = diff({}, { toString: "x", constructor: 1 }) as DiffResult;
    expect(result.added).toEqual({ toString: "x", constructor: 1 });
    expect(result.changed).toEqual({});
  });

  test("key named like an Object.prototype member is removed", () => {
    const result = diff({ hasOwnProperty: 1 }, {}) as DiffResult;
    expect(result.removed).toEqual({ hasOwnProperty: 1 });
  });

  test("flattened diff", () => {
    expect(diffFlattened({ a: 1 }, { a: 1, valueOf: 2 })).toEqual({ valueOf: { from: undefined, to: 2 } });
  });
});

describe("flattened diff: added/removed values without leaves are not lost", () => {
  test("added empty object and empty array", () => {
    expect(diffFlattened({}, { o: {}, arr: [] })).toEqual({
      o: { from: undefined, to: {} },
      arr: { from: undefined, to: [] },
    });
  });

  test("removed empty object", () => {
    expect(diffFlattened({ o: {} }, {})).toEqual({ o: { from: {}, to: undefined } });
    expect(diffFlattened({ cfg: { o: {} } }, { cfg: {} })).toEqual({ "cfg.o": { from: {}, to: undefined } });
  });

  test("added and removed Date", () => {
    const d = new Date(0);
    expect(diffFlattened({ old: d }, { created: d })).toEqual({
      created: { from: undefined, to: d },
      old: { from: d, to: undefined },
    });
  });
});

describe("flattened diff: nested added/removed objects are flattened once, like top-level ones", () => {
  test("added nested object inside an existing object", () => {
    expect(diffFlattened({ u: { a: 1 } }, { u: { a: 1, p: { x: 1 } } })).toEqual({
      "u.p.x": { from: undefined, to: 1 },
    });
  });

  test("added nested object inside an empty object", () => {
    expect(diffFlattened({ u: {} }, { u: { p: { x: 1 } } })).toEqual({ "u.p.x": { from: undefined, to: 1 } });
  });

  test("removed nested object", () => {
    expect(diffFlattened({ u: { a: 1, p: { x: 1 } } }, { u: { a: 1 } })).toEqual({
      "u.p.x": { from: 1, to: undefined },
    });
  });

  test("same shape as the top-level case", () => {
    expect(diffFlattened({}, { p: { x: 1 } })).toEqual({ "p.x": { from: undefined, to: 1 } });
  });
});

describe("circular references do not crash", () => {
  function makeNode(name: string) {
    const node: any = { name, child: { label: "c" } };
    node.self = node;
    node.child.parent = node;
    return node;
  }

  test("diff", () => {
    const result = diff(makeNode("a"), makeNode("b")) as DiffResult;
    expect(result.changed.name).toEqual({ from: "a", to: "b" });
  });

  test("diff with arrays containing cycles", () => {
    const a: any[] = [1];
    a.push(a, "x");
    const b: any[] = [1];
    b.push(b, "y");
    const result = diff({ list: a }, { list: b }) as DiffResult;
    expect((result.changed.list as any).changed).toContainEqual({ index: 2, from: "x", to: "y" });
  });

  test("flattened diff", () => {
    expect(smartDiff(makeNode("a"), makeNode("b"), { flatten: true })).toEqual({
      name: { from: "a", to: "b" },
    });
  });

  test("flattened diff of an added circular object", () => {
    const added: any = { v: 1 };
    added.me = added;
    const flat = diffFlattened({}, { added }) as FlatDiff;
    expect(flat["added.v"]).toEqual({ from: undefined, to: 1 });
  });
});

describe("flattened and nested diff agree", () => {
  test("type change object -> array and primitive -> object", () => {
    const a = { x: { k: 1 }, y: 1 };
    const b = { x: [1], y: { k: 1 } };
    expect(diffFlattened(a, b)).toEqual({
      x: { from: { k: 1 }, to: [1] },
      y: { from: 1, to: { k: 1 } },
    });
  });

  test("array element objects: change, add, remove", () => {
    const a = { list: [{ id: 1, v: "a" }, { id: 2 }] };
    const b = { list: [{ id: 1, v: "b" }] };
    expect(diffFlattened(a, b)).toEqual({
      "list[0].v": { from: "a", to: "b" },
      "list[1].id": { from: 2, to: undefined },
    });
  });
});
