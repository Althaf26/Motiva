export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details: unknown = {}) {
    super(message)
  }
}

export function serial(value:unknown):any {
  // Decimal.toJSON() normally returns text. Convert first, including nested rows.
  if (value === null || value === undefined) return value ?? null
  if (typeof value === 'bigint') {
    const n = Number(value)
    if (!Number.isSafeInteger(n)) throw new ApiError(500,'UNSAFE_NUMBER','Nilai melebihi batas presisi bilangan.')
    return n
  }
  if (value instanceof Date) return value.toISOString()
  if (typeof value === 'object' && typeof (value as {toNumber?:unknown}).toNumber === 'function') {
    return Number(value)
  }
  if (Array.isArray(value)) return value.map(serial)
  if (typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,serial(v)]))
  return value
}

