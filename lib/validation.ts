export class AppError extends Error {
 status: number;
 constructor(message: string, status = 400) { super(message); this.status = status; }
}
export function text(value: unknown, name: string, max = 160, optional = false): string {
 if (typeof value !== 'string' || (!optional && !value.trim()) || value.length > max) throw new AppError(`${name} is required and must be at most ${max} characters.`);
 return value.trim();
}
export function integer(value: unknown, name: string, min = 0, max = 2_000_000_000): number {
 if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > max) throw new AppError(`${name} must be a whole number between ${min} and ${max}.`);
 return value;
}
export function choice<T extends string>(value: unknown, values: readonly T[], name: string): T {
 if (typeof value !== 'string' || !values.includes(value as T)) throw new AppError(`Invalid ${name}.`);
 return value as T;
}
export function id(value: unknown): string {
 if (typeof value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) throw new AppError('Invalid record identifier.');
 return value;
}
export function date(value: unknown): string {
 if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0,10) !== value) throw new AppError('Enter a valid date.');
 return value;
}
export function email(value: unknown): string {
 const result=text(value,'Email',254);
 if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result)) throw new AppError('Enter a valid email address.');
 return result;
}
export function record(value: unknown): Record<string,unknown> {
 if (!value || typeof value !== 'object' || Array.isArray(value)) throw new AppError('Invalid request body.');
 return value as Record<string,unknown>;
}
