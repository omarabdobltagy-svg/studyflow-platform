export interface ZodLiteIssue {
  path: Array<string | number>;
  message: string;
}

export class ZodLiteError extends Error {
  readonly issues: ZodLiteIssue[];

  constructor(issues: ZodLiteIssue[]) {
    super(issues[0]?.message ?? "Validation failed");
    this.name = "ZodError";
    this.issues = issues;
  }
}

type CheckResult<T> =
  | { ok: true; value: T }
  | { ok: false; issues: ZodLiteIssue[] };

export type SafeParseResult<T> =
  | { success: true; data: T }
  | { success: false; error: ZodLiteError };

function formatPath(path: Array<string | number>): string {
  return path.length > 0 ? `${path.join(".")}: ` : "";
}

export abstract class ZodType<T = unknown> {
  declare readonly _output: T;

  abstract _check(val: unknown, path: Array<string | number>): CheckResult<T>;

  safeParse(val: unknown): SafeParseResult<T> {
    const res = this._check(val, []);
    if (res.ok) {
      return { success: true, data: res.value };
    }
    return { success: false, error: new ZodLiteError(res.issues) };
  }

  parse(val: unknown): T {
    const res = this.safeParse(val);
    if (!res.success) {
      throw res.error;
    }
    return res.data;
  }

  optional(): ZodType<T | undefined> {
    return new ZodOptional(this);
  }

  nullable(): ZodType<T | null> {
    return new ZodNullable(this);
  }
}

class ZodOptional<T> extends ZodType<T | undefined> {
  constructor(private readonly inner: ZodType<T>) {
    super();
  }

  _check(val: unknown, path: Array<string | number>): CheckResult<T | undefined> {
    if (val === undefined) {
      return { ok: true, value: undefined };
    }
    return this.inner._check(val, path);
  }
}

class ZodNullable<T> extends ZodType<T | null> {
  constructor(private readonly inner: ZodType<T>) {
    super();
  }

  _check(val: unknown, path: Array<string | number>): CheckResult<T | null> {
    if (val === null) {
      return { ok: true, value: null };
    }
    return this.inner._check(val, path);
  }
}

type StringCheck = (val: string, path: Array<string | number>) => string | null;

class ZodString extends ZodType<string> {
  constructor(private readonly checks: readonly StringCheck[] = []) {
    super();
  }

  _check(val: unknown, path: Array<string | number>): CheckResult<string> {
    if (typeof val !== "string") {
      return {
        ok: false,
        issues: [{ path, message: `${formatPath(path)}Expected string` }],
      };
    }
    for (const check of this.checks) {
      const err = check(val, path);
      if (err !== null) {
        return { ok: false, issues: [{ path, message: err }] };
      }
    }
    return { ok: true, value: val };
  }

  min(len: number, message?: string): ZodString {
    return new ZodString([
      ...this.checks,
      (val, path) =>
        val.length >= len
          ? null
          : message ?? `${formatPath(path)}String must contain at least ${len} character(s)`,
    ]);
  }

  max(len: number, message?: string): ZodString {
    return new ZodString([
      ...this.checks,
      (val, path) =>
        val.length <= len
          ? null
          : message ?? `${formatPath(path)}String must contain at most ${len} character(s)`,
    ]);
  }

  regex(pattern: RegExp, message?: string): ZodString {
    const safePattern = pattern.global || pattern.sticky
      ? new RegExp(pattern.source, pattern.flags.replace(/[gy]/g, ""))
      : pattern;
    return new ZodString([
      ...this.checks,
      (val, path) =>
        safePattern.test(val) ? null : message ?? `${formatPath(path)}Invalid format`,
    ]);
  }
}

type NumberCheck = (val: number, path: Array<string | number>) => string | null;

class ZodNumber extends ZodType<number> {
  constructor(private readonly checks: readonly NumberCheck[] = []) {
    super();
  }

  _check(val: unknown, path: Array<string | number>): CheckResult<number> {
    if (typeof val !== "number" || !Number.isFinite(val)) {
      return {
        ok: false,
        issues: [{ path, message: `${formatPath(path)}Expected number` }],
      };
    }
    for (const check of this.checks) {
      const err = check(val, path);
      if (err !== null) {
        return { ok: false, issues: [{ path, message: err }] };
      }
    }
    return { ok: true, value: val };
  }

  int(message?: string): ZodNumber {
    return new ZodNumber([
      ...this.checks,
      (val, path) =>
        Number.isInteger(val) ? null : message ?? `${formatPath(path)}Expected integer`,
    ]);
  }

  min(minVal: number, message?: string): ZodNumber {
    return new ZodNumber([
      ...this.checks,
      (val, path) =>
        val >= minVal
          ? null
          : message ?? `${formatPath(path)}Number must be greater than or equal to ${minVal}`,
    ]);
  }

  max(maxVal: number, message?: string): ZodNumber {
    return new ZodNumber([
      ...this.checks,
      (val, path) =>
        val <= maxVal
          ? null
          : message ?? `${formatPath(path)}Number must be less than or equal to ${maxVal}`,
    ]);
  }
}

class ZodBoolean extends ZodType<boolean> {
  _check(val: unknown, path: Array<string | number>): CheckResult<boolean> {
    if (typeof val !== "boolean") {
      return {
        ok: false,
        issues: [{ path, message: `${formatPath(path)}Expected boolean` }],
      };
    }
    return { ok: true, value: val };
  }
}

class ZodLiteral<T extends string | number | boolean> extends ZodType<T> {
  constructor(readonly value: T) {
    super();
  }

  _check(val: unknown, path: Array<string | number>): CheckResult<T> {
    if (val !== this.value) {
      return {
        ok: false,
        issues: [{ path, message: `${formatPath(path)}Expected literal ${String(this.value)}` }],
      };
    }
    return { ok: true, value: this.value };
  }
}

class ZodEnum<const T extends readonly [string, ...string[]]> extends ZodType<T[number]> {
  constructor(readonly options: T) {
    super();
  }

  _check(val: unknown, path: Array<string | number>): CheckResult<T[number]> {
    if (typeof val !== "string" || !this.options.includes(val)) {
      return {
        ok: false,
        issues: [
          {
            path,
            message: `${formatPath(path)}Invalid enum value, expected one of: ${this.options.join(", ")}`,
          },
        ],
      };
    }
    return { ok: true, value: val as T[number] };
  }
}

class ZodArray<T> extends ZodType<T[]> {
  constructor(private readonly element: ZodType<T>) {
    super();
  }

  _check(val: unknown, path: Array<string | number>): CheckResult<T[]> {
    if (!Array.isArray(val)) {
      return {
        ok: false,
        issues: [{ path, message: `${formatPath(path)}Expected array` }],
      };
    }
    const out: T[] = [];
    for (let i = 0; i < val.length; i++) {
      const res = this.element._check(val[i], [...path, i]);
      if (!res.ok) {
        return res;
      }
      out.push(res.value);
    }
    return { ok: true, value: out };
  }
}

class ZodRecord<K extends string, V> extends ZodType<Record<K, V>> {
  constructor(
    private readonly keySchema: ZodType<K>,
    private readonly valueSchema: ZodType<V>,
  ) {
    super();
  }

  _check(val: unknown, path: Array<string | number>): CheckResult<Record<K, V>> {
    if (typeof val !== "object" || val === null || Array.isArray(val)) {
      return {
        ok: false,
        issues: [{ path, message: `${formatPath(path)}Expected object` }],
      };
    }
    const out: Record<string, V> = {};
    for (const [k, v] of Object.entries(val)) {
      if (k === "__proto__" || k === "constructor" || k === "prototype") {
        continue;
      }
      const keyRes = this.keySchema._check(k, [...path, k]);
      if (!keyRes.ok) {
        return keyRes;
      }
      const valRes = this.valueSchema._check(v, [...path, k]);
      if (!valRes.ok) {
        return valRes;
      }
      out[keyRes.value] = valRes.value;
    }
    return { ok: true, value: out as Record<K, V> };
  }
}

type ShapeOutput<S extends Record<string, ZodType<unknown>>> = {
  [K in keyof S]: S[K]["_output"];
};

class ZodObject<S extends Record<string, ZodType<unknown>>> extends ZodType<ShapeOutput<S>> {
  constructor(readonly shape: S) {
    super();
  }

  _check(val: unknown, path: Array<string | number>): CheckResult<ShapeOutput<S>> {
    if (typeof val !== "object" || val === null || Array.isArray(val)) {
      return {
        ok: false,
        issues: [{ path, message: `${formatPath(path)}Expected object` }],
      };
    }
    const input = val as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(this.shape)) {
      const fieldSchema = this.shape[key];
      const hasOwn = Object.prototype.hasOwnProperty.call(input, key);
      const res = fieldSchema._check(hasOwn ? input[key] : undefined, [...path, key]);
      if (!res.ok) {
        return res;
      }
      if (res.value !== undefined || hasOwn) {
        out[key] = res.value;
      }
    }
    return { ok: true, value: out as ShapeOutput<S> };
  }
}

class ZodDiscriminatedUnion<
  D extends string,
  O extends readonly ZodObject<Record<string, ZodType<unknown>>>[],
> extends ZodType<O[number]["_output"]> {
  private readonly map = new Map<unknown, ZodObject<Record<string, ZodType<unknown>>>>();

  constructor(
    private readonly discriminator: D,
    readonly options: O,
  ) {
    super();
    for (const option of options) {
      const discSchema = option.shape[discriminator];
      if (discSchema instanceof ZodLiteral) {
        this.map.set(discSchema.value, option);
      } else if (discSchema instanceof ZodEnum) {
        for (const v of discSchema.options) {
          this.map.set(v, option);
        }
      }
    }
  }

  _check(val: unknown, path: Array<string | number>): CheckResult<O[number]["_output"]> {
    if (typeof val !== "object" || val === null || Array.isArray(val)) {
      return {
        ok: false,
        issues: [{ path, message: `${formatPath(path)}Expected object` }],
      };
    }
    const discVal = (val as Record<string, unknown>)[this.discriminator];
    const matched = this.map.get(discVal);
    if (!matched) {
      const discPath = [...path, this.discriminator];
      return {
        ok: false,
        issues: [
          {
            path: discPath,
            message: `${formatPath(discPath)}Invalid discriminator value`,
          },
        ],
      };
    }
    return matched._check(val, path);
  }
}

function record<V>(valueSchema: ZodType<V>): ZodRecord<string, V>;
function record<K extends string, V>(
  keySchema: ZodType<K>,
  valueSchema: ZodType<V>,
): ZodRecord<K, V>;
function record(
  first: ZodType<unknown>,
  second?: ZodType<unknown>,
): ZodRecord<string, unknown> {
  if (second) {
    return new ZodRecord(first as ZodType<string>, second);
  }
  return new ZodRecord(new ZodString(), first);
}

export const z = {
  string: () => new ZodString(),
  number: () => new ZodNumber(),
  boolean: () => new ZodBoolean(),
  literal: <const T extends string | number | boolean>(value: T) => new ZodLiteral(value),
  enum: <const T extends readonly [string, ...string[]]>(values: T) => new ZodEnum(values),
  array: <T>(element: ZodType<T>) => new ZodArray(element),
  record,
  object: <S extends Record<string, ZodType<unknown>>>(shape: S) => new ZodObject(shape),
  discriminatedUnion: <
    D extends string,
    O extends readonly ZodObject<Record<string, ZodType<unknown>>>[],
  >(
    discriminator: D,
    options: O,
  ) => new ZodDiscriminatedUnion(discriminator, options),
};

export namespace z {
  export type infer<T extends { _output: unknown }> = T["_output"];
}
