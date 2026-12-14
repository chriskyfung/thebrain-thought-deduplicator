/**
 * Byte formatting utilities — pure, domain-agnostic, zero dependencies.
 * Matches Windows Explorer / TheBrain conventions: 113 KB, 2.4 MB, 1.0 GB
 */

const UNITS = ['B', 'KB', 'MB', 'GB', 'TB'] as const;
type ByteUnit = (typeof UNITS)[number];

export interface FormattedBytes {
  value: number;
  unit: ByteUnit;
  formatted: string;
}

/**
 * Convert raw bytes to human-readable string.
 * @param bytes - Raw byte count (non-negative integer)
 * @param options.precision - Decimal places for KB+ units (default: 1)
 * @returns Formatted string like "2.4 MB", "113 KB", "500 B"
 */
export function formatBytes(bytes: number, options?: { precision?: number }): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes === 0) return '0 B';

  const precision = options?.precision ?? 1;
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  const unit = UNITS[Math.min(i, UNITS.length - 1)];
  const value = bytes / Math.pow(1024, i);

  // Integer for bytes, configurable precision for KB+
  const formatted = i === 0 ? value.toFixed(0) : value.toFixed(precision);
  return `${formatted} ${unit}`;
}

/**
 * Parse formatted string back to bytes (e.g., "2.4 MB" → 2516582).
 * Returns null if format unrecognized.
 */
export function parseBytes(formatted: string): number | null {
  const match = formatted.trim().match(/^([\d.]+)\s*([KMGT]?B)$/i);
  if (!match) return null;

  const valueStr = match[1];
  const unitStr = match[2];
  if (!valueStr || !unitStr) return null;

  const value = parseFloat(valueStr);
  const unit = unitStr.toUpperCase() as ByteUnit;
  const unitIndex = UNITS.indexOf(unit);
  if (unitIndex === -1) return null;

  return Math.round(value * Math.pow(1024, unitIndex));
}
