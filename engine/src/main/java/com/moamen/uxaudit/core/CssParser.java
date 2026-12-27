package com.moamen.uxaudit.core;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * A deliberately small CSS reader: it understands the selector forms that
 * decide colour, size and visibility in real pages (tag, class, id, attribute,
 * descendant and child combinators, comma lists) and flattens @media blocks.
 * Pseudo-class and pseudo-element rules are skipped for cascade matching,
 * because a hover colour is not the resting colour of the element.
 */
public final class CssParser {

    public record CssRule(String selector, Map<String, String> declarations, int order, int specificity) {
        public boolean isImportant(String property) {
            String value = declarations.get(property);
            return value != null && value.contains("!important");
        }
    }

    private CssParser() {
    }

    public static List<CssRule> parse(String css) {
        List<CssRule> rules = new ArrayList<>();
        if (css == null || css.isBlank()) {
            return rules;
        }
        String withoutComments = css.replaceAll("(?s)/\\*.*?\\*/", " ");
        parseBlock(withoutComments, rules);
        return rules;
    }

    private static void parseBlock(String css, List<CssRule> rules) {
        int index = 0;
        int order = rules.size();
        while (index < css.length()) {
            int open = css.indexOf('{', index);
            if (open < 0) {
                break;
            }
            String selectorText = css.substring(index, open).trim();
            int depth = 1;
            int cursor = open + 1;
            while (cursor < css.length() && depth > 0) {
                char current = css.charAt(cursor);
                if (current == '{') {
                    depth++;
                } else if (current == '}') {
                    depth--;
                }
                cursor++;
            }
            String body = css.substring(open + 1, Math.max(open + 1, cursor - 1));

            if (selectorText.startsWith("@")) {
                // Flatten conditional groups; ignore keyframes, fonts and the like.
                if (selectorText.startsWith("@media") || selectorText.startsWith("@supports")
                        || selectorText.startsWith("@layer")) {
                    parseBlock(body, rules);
                }
            } else {
                Map<String, String> declarations = parseDeclarations(body);
                if (!declarations.isEmpty()) {
                    for (String selector : selectorText.split(",")) {
                        String cleaned = selector.trim();
                        if (cleaned.isEmpty()) {
                            continue;
                        }
                        rules.add(new CssRule(cleaned, declarations, order++, specificity(cleaned)));
                    }
                }
            }
            index = cursor;
        }
    }

    private static Map<String, String> parseDeclarations(String body) {
        Map<String, String> declarations = new LinkedHashMap<>();
        for (String part : body.split(";")) {
            int colon = part.indexOf(':');
            if (colon <= 0) {
                continue;
            }
            String property = part.substring(0, colon).trim().toLowerCase(java.util.Locale.ROOT);
            String value = part.substring(colon + 1).trim();
            if (!property.isEmpty() && !value.isEmpty()) {
                declarations.put(property, value);
            }
        }
        return declarations;
    }

    /** id count, then class/attribute count, then element count, packed into one int. */
    public static int specificity(String selector) {
        int ids = 0;
        int classes = 0;
        int elements = 0;
        String text = selector;
        for (int i = 0; i < text.length(); i++) {
            char c = text.charAt(i);
            if (c == '#') {
                ids++;
            } else if (c == '.' || c == '[' || c == ':') {
                classes++;
            }
        }
        for (String token : text.split("[\\s>+~]+")) {
            if (token.isEmpty()) {
                continue;
            }
            char first = token.charAt(0);
            if (first != '.' && first != '#' && first != '[' && first != ':' && first != '*') {
                elements++;
            }
        }
        return ids * 100 + classes * 10 + elements;
    }

    public static boolean hasPseudo(String selector) {
        return selector.contains(":");
    }
}
