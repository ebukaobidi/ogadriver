<?php

namespace App\Support;

use InvalidArgumentException;

/**
 * Exact integer minor-unit (Kobo) monetary helper.
 * Eliminates IEEE-754 floating-point drift from financial calculations.
 */
final class Money
{
    public const CURRENCY = 'NGN';
    public const MINOR_UNITS_PER_MAJOR = 100;

    /**
     * Convert a decimal Naira value (string, int, or numeric) to exact integer Kobo
     * using string parsing rather than floating-point multiplication.
     */
    public static function toKobo(string|int|float|null $majorAmount): int
    {
        if ($majorAmount === null || $majorAmount === '') {
            return 0;
        }

        $raw = is_float($majorAmount)
            ? number_format($majorAmount, 2, '.', '')
            : trim((string) $majorAmount);

        $raw = str_replace([',', ' '], '', $raw);

        if (!preg_match('/^[+-]?\d+(?:\.\d+)?$/', $raw)) {
            throw new InvalidArgumentException("Invalid monetary amount: {$raw}");
        }

        $negative = str_starts_with($raw, '-');
        $unsigned = ltrim($raw, '+-');
        $parts = explode('.', $unsigned, 2);
        $whole = (int) $parts[0];
        $fracRaw = $parts[1] ?? '';

        // Round half-up on 3rd decimal digit if present
        $fracPadded = str_pad($fracRaw, 3, '0');
        $koboPart = (int) substr($fracPadded, 0, 2);
        $thirdDigit = (int) substr($fracPadded, 2, 1);
        if ($thirdDigit >= 5) {
            $koboPart++;
            if ($koboPart >= 100) {
                $whole++;
                $koboPart -= 100;
            }
        }

        $total = ($whole * self::MINOR_UNITS_PER_MAJOR) + $koboPart;

        return $negative ? -$total : $total;
    }

    /**
     * Format integer Kobo as an exact decimal Naira string (e.g. 15000 -> "150.00").
     */
    public static function koboToDecimalString(int $kobo): string
    {
        $negative = $kobo < 0;
        $abs = abs($kobo);
        $whole = intdiv($abs, self::MINOR_UNITS_PER_MAJOR);
        $frac = $abs % self::MINOR_UNITS_PER_MAJOR;

        return ($negative ? '-' : '') . $whole . '.' . str_pad((string) $frac, 2, '0', STR_PAD_LEFT);
    }

    /**
     * Format integer Kobo for human display (e.g. 15000 -> "₦150.00").
     */
    public static function formatNgn(int $kobo): string
    {
        $negative = $kobo < 0;
        $abs = abs($kobo);
        $whole = number_format(intdiv($abs, self::MINOR_UNITS_PER_MAJOR));
        $frac = str_pad((string) ($abs % self::MINOR_UNITS_PER_MAJOR), 2, '0', STR_PAD_LEFT);

        return ($negative ? '-' : '') . '₦' . $whole . '.' . $frac;
    }
}
