package com.moamen.uxaudit.core;

import java.util.Locale;
import java.util.Map;
import java.util.Optional;

/** A colour as the browser would use it: 8-bit channels and an alpha in 0..1. */
public record Rgba(int r, int g, int b, double a) {

    public boolean isTransparent() {
        return a <= 0.01;
    }

    /** Composite this colour over an opaque backdrop. */
    public Rgba over(Rgba backdrop) {
        double alpha = Math.min(1.0, Math.max(0.0, a));
        if (alpha >= 0.999) {
            return new Rgba(r, g, b, 1.0);
        }
        int mixedR = (int) Math.round(r * alpha + backdrop.r * (1 - alpha));
        int mixedG = (int) Math.round(g * alpha + backdrop.g * (1 - alpha));
        int mixedB = (int) Math.round(b * alpha + backdrop.b * (1 - alpha));
        return new Rgba(mixedR, mixedG, mixedB, 1.0);
    }

    public String hex() {
        return String.format(Locale.ROOT, "#%02x%02x%02x", r, g, b);
    }
}
