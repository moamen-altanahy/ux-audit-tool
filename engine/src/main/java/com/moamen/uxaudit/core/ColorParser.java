package com.moamen.uxaudit.core;

import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Parses the colour notations that appear in real stylesheets: hex, rgb(),
 * rgba(), the modern space-separated rgb() form, and the common named colours.
 * Anything else (gradients, system colours, currentColor) returns empty and the
 * rule that needed it says so instead of guessing.
 */
public final class ColorParser {

    private static final Pattern HEX = Pattern.compile("^#([0-9a-f]{3,8})$", Pattern.CASE_INSENSITIVE);
    private static final Pattern FUNCTIONAL = Pattern.compile(
            "^(rgba?|hsla?)\\(([^)]*)\\)$", Pattern.CASE_INSENSITIVE);
    private static final Pattern RGB_PREFIX = Pattern.compile("^rgb\\(.*", Pattern.CASE_INSENSITIVE);

    private static final Map<String, String> NAMED = Map.ofEntries(
            Map.entry("black", "#000000"),
            Map.entry("white", "#ffffff"),
            Map.entry("red", "#ff0000"),
            Map.entry("green", "#008000"),
            Map.entry("blue", "#0000ff"),
            Map.entry("gray", "#808080"),
            Map.entry("grey", "#808080"),
            Map.entry("silver", "#c0c0c0"),
            Map.entry("maroon", "#800000"),
            Map.entry("navy", "#000080"),
            Map.entry("olive", "#808000"),
            Map.entry("purple", "#800080"),
            Map.entry("teal", "#008080"),
            Map.entry("yellow", "#ffff00"),
            Map.entry("orange", "#ffa500"),
            Map.entry("darkorange", "#ff8c00"),
            Map.entry("darkgreen", "#006400"),
            Map.entry("forestgreen", "#228b22"),
            Map.entry("seagreen", "#2e8b57"),
            Map.entry("whitesmoke", "#f5f5f5"),
            Map.entry("gainsboro", "#dcdcdc"),
            Map.entry("lightgray", "#d3d3d3"),
            Map.entry("lightgrey", "#d3d3d3"),
            Map.entry("dimgray", "#696969"),
            Map.entry("dimgrey", "#696969"),
            Map.entry("slategray", "#708090"),
            Map.entry("darkslategray", "#2f4f4f"),
            Map.entry("beige", "#f5f5dc"),
            Map.entry("ivory", "#fffff0"),
            Map.entry("crimson", "#dc143c"),
            Map.entry("firebrick", "#b22222"),
            Map.entry("goldenrod", "#daa520"),
            Map.entry("gold", "#ffd700"),
            Map.entry("tomato", "#ff6347"),
            Map.entry("salmon", "#fa8072"),
            Map.entry("khaki", "#f0e68c"),
            Map.entry("midnightblue", "#191970"),
            Map.entry("steelblue", "#4682b4"),
            Map.entry("skyblue", "#87ceeb"),
            Map.entry("royalblue", "#4169e1"),
            Map.entry("cornflowerblue", "#6495ed"),
            Map.entry("dodgerblue", "#1e90ff"),
            Map.entry("rebeccapurple", "#663399")
    );

    private ColorParser() {
    }

    public static Optional<Rgba> parse(String raw) {
        if (raw == null) {
            return Optional.empty();
        }
        String value = raw.trim().toLowerCase(Locale.ROOT);
        if (value.isEmpty() || value.startsWith("url(") || value.contains("gradient")) {
            return Optional.empty();
        }
        if (value.equals("transparent")) {
            return Optional.of(new Rgba(0, 0, 0, 0.0));
        }
        if (value.equals("currentcolor") || value.equals("inherit") || value.equals("initial")
                || value.equals("unset") || value.equals("revert") || value.startsWith("var(")) {
            return Optional.empty();
        }
        String named = NAMED.get(value);
        if (named != null) {
            value = named;
        }
        Matcher hex = HEX.matcher(value);
        if (hex.matches()) {
            return parseHex(hex.group(1));
        }
        Matcher functional = FUNCTIONAL.matcher(value);
        if (functional.matches()) {
            return parseFunctional(functional.group(1), functional.group(2));
        }
        return Optional.empty();
    }

    private static Optional<Rgba> parseHex(String digits) {
        String hex = digits;
        if (hex.length() == 3 || hex.length() == 4) {
            StringBuilder expanded = new StringBuilder();
            for (char c : hex.toCharArray()) {
                expanded.append(c).append(c);
            }
            hex = expanded.toString();
        }
        if (hex.length() != 6 && hex.length() != 8) {
            return Optional.empty();
        }
        try {
            int r = Integer.parseInt(hex.substring(0, 2), 16);
            int g = Integer.parseInt(hex.substring(2, 4), 16);
            int b = Integer.parseInt(hex.substring(4, 6), 16);
            double a = hex.length() == 8 ? Integer.parseInt(hex.substring(6, 8), 16) / 255.0 : 1.0;
            return Optional.of(new Rgba(r, g, b, a));
        } catch (NumberFormatException error) {
            return Optional.empty();
        }
    }

    private static Optional<Rgba> parseFunctional(String function, String body) {
        String normalized = body.trim().replace("/", " ").replace(",", " ");
        String[] parts = normalized.split("\\s+");
        if (parts.length < 3) {
            return Optional.empty();
        }
        try {
            double alpha = parts.length >= 4 ? parseAlpha(parts[3]) : 1.0;
            if (function.startsWith("rgb")) {
                return Optional.of(new Rgba(
                        channel(parts[0]), channel(parts[1]), channel(parts[2]), alpha));
            }
            double hue = Double.parseDouble(parts[0].replace("deg", "").trim());
            double saturation = percent(parts[1]);
            double lightness = percent(parts[2]);
            return Optional.of(hslToRgb(hue, saturation, lightness, alpha));
        } catch (NumberFormatException error) {
            return Optional.empty();
        }
    }

    private static int channel(String token) {
        String value = token.trim();
        if (value.endsWith("%")) {
            double percentage = Double.parseDouble(value.substring(0, value.length() - 1));
            return clamp((int) Math.round(percentage * 2.55));
        }
        return clamp((int) Math.round(Double.parseDouble(value)));
    }

    private static double parseAlpha(String token) {
        String value = token.trim();
        double alpha = value.endsWith("%")
                ? Double.parseDouble(value.substring(0, value.length() - 1)) / 100.0
                : Double.parseDouble(value);
        return Math.min(1.0, Math.max(0.0, alpha));
    }

    private static double percent(String token) {
        String value = token.trim();
        if (value.endsWith("%")) {
            value = value.substring(0, value.length() - 1);
        }
        return Math.min(100.0, Math.max(0.0, Double.parseDouble(value))) / 100.0;
    }

    private static int clamp(int value) {
        return Math.min(255, Math.max(0, value));
    }

    static Rgba hslToRgb(double hue, double saturation, double lightness, double alpha) {
        double h = ((hue % 360) + 360) % 360 / 360.0;
        double s = saturation;
        double l = lightness;
        double q = l < 0.5 ? l * (1 + s) : l + s - l * s;
        double p = 2 * l - q;
        int r = clamp((int) Math.round(hueToChannel(p, q, h + 1.0 / 3.0) * 255));
        int g = clamp((int) Math.round(hueToChannel(p, q, h) * 255));
        int b = clamp((int) Math.round(hueToChannel(p, q, h - 1.0 / 3.0) * 255));
        return new Rgba(r, g, b, alpha);
    }

    private static double hueToChannel(double p, double q, double t) {
        double value = t;
        if (value < 0) value += 1;
        if (value > 1) value -= 1;
        if (value < 1.0 / 6.0) return p + (q - p) * 6 * value;
        if (value < 1.0 / 2.0) return q;
        if (value < 2.0 / 3.0) return p + (q - p) * (2.0 / 3.0 - value) * 6;
        return p;
    }
}
