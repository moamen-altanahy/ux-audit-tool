package com.moamen.uxaudit.core;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.jsoup.nodes.Element;

/**
 * Matches the small selector grammar the CSS reader produces against a live
 * jsoup element: type, class, id, attribute, universal, descendant and child
 * combinators. A selector it cannot understand simply does not match, which
 * keeps a rule from inventing a colour it never saw.
 */
public final class SelectorMatcher {

    private SelectorMatcher() {
    }

    public static boolean matches(String selector, Element element) {
        if (selector == null || element == null) {
            return false;
        }
        String cleaned = selector.trim();
        if (cleaned.isEmpty() || cleaned.contains("+") || cleaned.contains("~")) {
            return false;
        }
        List<String> compounds = new ArrayList<>();
        List<Boolean> childCombinator = new ArrayList<>();
        StringBuilder current = new StringBuilder();
        boolean nextIsChild = false;
        for (int i = 0; i < cleaned.length(); i++) {
            char c = cleaned.charAt(i);
            if (Character.isWhitespace(c)) {
                if (current.length() > 0) {
                    compounds.add(current.toString());
                    current.setLength(0);
                    childCombinator.add(nextIsChild);
                    nextIsChild = false;
                }
            } else if (c == '>') {
                if (current.length() > 0) {
                    compounds.add(current.toString());
                    current.setLength(0);
                    childCombinator.add(nextIsChild);
                }
                nextIsChild = true;
            } else {
                current.append(c);
            }
        }
        if (current.length() > 0) {
            compounds.add(current.toString());
            childCombinator.add(nextIsChild);
        }
        if (compounds.isEmpty()) {
            return false;
        }
        // Right to left: the last compound must match this element.
        return matchFrom(compounds, childCombinator, compounds.size() - 1, element);
    }

    private static boolean matchFrom(List<String> compounds, List<Boolean> child, int index, Element element) {
        if (index < 0) {
            return true;
        }
        if (element == null) {
            return false;
        }
        if (!matchCompound(compounds.get(index), element)) {
            return false;
        }
        if (index == 0) {
            return true;
        }
        boolean directChild = Boolean.TRUE.equals(child.get(index));
        if (directChild) {
            return matchFrom(compounds, child, index - 1, element.parent());
        }
        Element ancestor = element.parent();
        while (ancestor != null) {
            if (matchFrom(compounds, child, index - 1, ancestor)) {
                return true;
            }
            ancestor = ancestor.parent();
        }
        return false;
    }

    private static boolean matchCompound(String compound, Element element) {
        String remaining = compound;
        if (remaining.equals("*")) {
            return true;
        }
        int index = 0;
        // Leading type selector.
        while (index < remaining.length()) {
            char c = remaining.charAt(index);
            if (c == '.' || c == '#' || c == '[') {
                break;
            }
            index++;
        }
        if (index > 0) {
            String type = remaining.substring(0, index).toLowerCase(Locale.ROOT);
            if (!type.equals("*") && !element.tagName().equalsIgnoreCase(type)) {
                return false;
            }
        }
        while (index < remaining.length()) {
            char marker = remaining.charAt(index);
            if (marker == '.') {
                int end = index + 1;
                while (end < remaining.length() && remaining.charAt(end) != '.' && remaining.charAt(end) != '#'
                        && remaining.charAt(end) != '[') {
                    end++;
                }
                String className = remaining.substring(index + 1, end);
                if (className.isEmpty() || !element.hasClass(className)) {
                    return false;
                }
                index = end;
            } else if (marker == '#') {
                int end = index + 1;
                while (end < remaining.length() && remaining.charAt(end) != '.' && remaining.charAt(end) != '#'
                        && remaining.charAt(end) != '[') {
                    end++;
                }
                String id = remaining.substring(index + 1, end);
                if (id.isEmpty() || !id.equals(element.id())) {
                    return false;
                }
                index = end;
            } else if (marker == '[') {
                int end = remaining.indexOf(']', index);
                if (end < 0) {
                    return false;
                }
                String attribute = remaining.substring(index + 1, end);
                if (!matchAttribute(attribute, element)) {
                    return false;
                }
                index = end + 1;
            } else {
                return false;
            }
        }
        return true;
    }

    private static boolean matchAttribute(String attribute, Element element) {
        int equals = attribute.indexOf('=');
        if (equals < 0) {
            return element.hasAttr(attribute.trim());
        }
        String name = attribute.substring(0, equals).trim();
        String value = attribute.substring(equals + 1).trim().replace("\"", "").replace("'", "");
        if (value.endsWith("]")) {
            value = value.substring(0, value.length() - 1);
        }
        return element.hasAttr(name) && element.attr(name).equalsIgnoreCase(value);
    }
}
