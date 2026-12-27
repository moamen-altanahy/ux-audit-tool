package com.moamen.uxaudit.core;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.IdentityHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.jsoup.nodes.Element;

/**
 * Computes the declared style of an element: matching stylesheet rules ordered
 * by specificity and source order, then the inline style on top.
 */
public final class StyleResolver {

    private final List<CssParser.CssRule> rules;
    private final Map<Element, Map<String, String>> cache = new IdentityHashMap<>();

    public StyleResolver(String css) {
        List<CssParser.CssRule> parsed = new ArrayList<>(CssParser.parse(css));
        parsed.sort(Comparator
                .comparingInt(CssParser.CssRule::specificity)
                .thenComparingInt(CssParser.CssRule::order));
        this.rules = parsed;
    }

    public Map<String, String> resolve(Element element) {
        Map<String, String> cached = cache.get(element);
        if (cached != null) {
            return cached;
        }
        Map<String, String> declarations = new java.util.LinkedHashMap<>();
        for (CssParser.CssRule rule : rules) {
            if (CssParser.hasPseudo(rule.selector())) {
                continue;
            }
            if (!SelectorMatcher.matches(rule.selector(), element)) {
                continue;
            }
            for (Map.Entry<String, String> entry : rule.declarations().entrySet()) {
                String property = entry.getKey();
                boolean important = entry.getValue().contains("!important");
                String value = entry.getValue().replace("!important", "").trim();
                String existing = declarations.get(property);
                if (existing != null && existing.contains("!important") && !important) {
                    continue;
                }
                declarations.put(property, important ? value + " !important" : value);
            }
        }
        String inline = element.attr("style");
        if (!inline.isEmpty()) {
            for (String part : inline.split(";")) {
                int colon = part.indexOf(':');
                if (colon <= 0) {
                    continue;
                }
                String property = part.substring(0, colon).trim().toLowerCase(Locale.ROOT);
                String value = part.substring(colon + 1).trim();
                if (!property.isEmpty() && !value.isEmpty()) {
                    declarations.put(property, value);
                }
            }
        }
        cache.put(element, declarations);
        return declarations;
    }

    public String value(Element element, String property) {
        return resolve(element).get(property);
    }

    /** The nearest declared background colour at or above this element. */
    public Rgba backgroundOf(Element element) {
        Element current = element;
        while (current != null) {
            String image = value(current, "background-image");
            if (image != null && (image.contains("gradient") || image.contains("url("))) {
                return null;
            }
            String shorthandAll = value(current, "background");
            if (shorthandAll != null && (shorthandAll.contains("gradient") || shorthandAll.contains("url("))) {
                return null;
            }
            String declared = value(current, "background-color");
            if (declared == null) {
                String shorthand = value(current, "background");
                if (shorthand != null && !shorthand.contains("gradient") && !shorthand.contains("url(")) {
                    for (String token : shorthand.split("\\s+")) {
                        var parsed = ColorParser.parse(token);
                        if (parsed.isPresent() && !parsed.get().isTransparent()) {
                            return parsed.get();
                        }
                    }
                }
            } else {
                var parsed = ColorParser.parse(declared);
                if (parsed.isPresent()) {
                    if (parsed.get().isTransparent()) {
                        current = current.parent();
                        continue;
                    }
                    Rgba own = parsed.get();
                    Rgba underneath = current.parent() == null ? new Rgba(255, 255, 255, 1.0) : backgroundOf(current.parent());
                    return own.over(underneath);
                }
                return null;
            }
            current = current.parent();
        }
        return new Rgba(255, 255, 255, 1.0);
    }

    public static double fontSizePx(Map<String, String> declarations, double fallback) {
        String raw = declarations.get("font-size");
        if (raw == null) {
            return fallback;
        }
        String value = raw.replace("!important", "").trim().toLowerCase(Locale.ROOT);
        try {
            if (value.endsWith("px")) {
                return Double.parseDouble(value.substring(0, value.length() - 2));
            }
            if (value.endsWith("rem") || value.endsWith("em")) {
                double factor = Double.parseDouble(value.substring(0, value.length() - (value.endsWith("rem") ? 3 : 2)));
                return factor * (value.endsWith("rem") ? 16.0 : fallback);
            }
            if (value.endsWith("pt")) {
                return Double.parseDouble(value.substring(0, value.length() - 2)) * 1.333;
            }
            switch (value) {
                case "xx-small": return 9.0;
                case "x-small": return 10.0;
                case "small": return 13.0;
                case "medium": return 16.0;
                case "large": return 18.0;
                case "x-large": return 24.0;
                case "xx-large": return 32.0;
                default: return fallback;
            }
        } catch (NumberFormatException error) {
            return fallback;
        }
    }

    public static int fontWeight(Map<String, String> declarations) {
        String raw = declarations.get("font-weight");
        if (raw == null) {
            return 400;
        }
        String value = raw.replace("!important", "").trim().toLowerCase(Locale.ROOT);
        if (value.equals("bold") || value.equals("bolder")) {
            return 700;
        }
        if (value.equals("normal") || value.equals("lighter")) {
            return 400;
        }
        try {
            return Integer.parseInt(value);
        } catch (NumberFormatException error) {
            return 400;
        }
    }
}
