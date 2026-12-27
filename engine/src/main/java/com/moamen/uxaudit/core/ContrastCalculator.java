package com.moamen.uxaudit.core;

/** WCAG 2.x contrast maths: relative luminance and the contrast ratio. */
public final class ContrastCalculator {

    public static final double AA_NORMAL = 4.5;
    public static final double AA_LARGE = 3.0;

    private ContrastCalculator() {
    }

    private static double channel(int value) {
        double srgb = value / 255.0;
        return srgb <= 0.03928 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
    }

    public static double relativeLuminance(Rgba color) {
        return 0.2126 * channel(color.r()) + 0.7152 * channel(color.g()) + 0.0722 * channel(color.b());
    }

    public static double ratio(Rgba foreground, Rgba background) {
        double first = relativeLuminance(foreground);
        double second = relativeLuminance(background);
        double lighter = Math.max(first, second);
        double darker = Math.min(first, second);
        return (lighter + 0.05) / (darker + 0.05);
    }

    /** Rounded to two decimals, the way an audit report quotes a ratio. */
    public static double roundedRatio(Rgba foreground, Rgba background) {
        return Math.round(ratio(foreground, background) * 100.0) / 100.0;
    }

    public static boolean isLargeText(double fontSizePx, int fontWeight) {
        if (fontSizePx >= 24.0) {
            return true;
        }
        return fontSizePx >= 18.66 && fontWeight >= 700;
    }

    public static double requiredRatio(double fontSizePx, int fontWeight) {
        return isLargeText(fontSizePx, fontWeight) ? AA_LARGE : AA_NORMAL;
    }
}
