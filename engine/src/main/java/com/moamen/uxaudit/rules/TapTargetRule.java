package com.moamen.uxaudit.rules;

import com.moamen.uxaudit.core.AuditContext;
import com.moamen.uxaudit.core.Finding;
import com.moamen.uxaudit.core.StyleResolver;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.jsoup.nodes.Element;

/**
 * Tap-target size from the declared box: width, height, padding, border and
 * font size. Inline links inside a paragraph are exempt, as WCAG 2.5.8 says,
 * and an element whose size cannot be read is not judged.
 */
public final class TapTargetRule implements Rule {

    private static final double MINIMUM = 24.0;
    private static final Set<String> TEXT_FLOW = Set.of("p", "li", "td", "span", "div", "blockquote", "figcaption");

    @Override
    public String id() {
        return "tap-target";
    }

    @Override
    public String category() {
        return "accessibility";
    }

    @Override
    public String severity() {
        return "medium";
    }

    @Override
    public String wcag() {
        return "2.5.8";
    }

    @Override
    public List<Finding> evaluate(AuditContext context) {
        List<String> small = new ArrayList<>();
        double smallest = Double.MAX_VALUE;
        String firstSelector = null;
        String firstSnippet = null;
        String smallestDetail = null;

        for (Element control : context.select(
                "a[href], button, select, [role=button], [role=link], input[type=submit], input[type=button], input[type=checkbox], input[type=radio]")) {
            Map<String, String> style = context.styles().resolve(control);
            if ("none".equalsIgnoreCase(style.getOrDefault("display", ""))) {
                continue;
            }
            if (control.tagName().equalsIgnoreCase("a") && isInlineTextLink(context, control, style)) {
                continue;
            }
            double fontSize = StyleResolver.fontSizePx(style, 16);
            double height = declaredSize(style, "height", fontSize, true);
            double width = declaredSize(style, "width", fontSize, false);

            double measuredValue = Double.MAX_VALUE;
            String dimension = null;
            if (height > 0 && height < MINIMUM) {
                measuredValue = height;
                dimension = "height";
            }
            if (width > 0 && width < MINIMUM && width < measuredValue) {
                measuredValue = width;
                dimension = "width";
            }
            if (dimension == null) {
                continue;
            }
            small.add(context.describe(control));
            if (firstSelector == null) {
                firstSelector = context.describe(control);
                firstSnippet = context.snippet(control);
            }
            if (measuredValue < smallest) {
                smallest = measuredValue;
                smallestDetail = dimension + " " + Math.round(measuredValue) + "px on " + context.describe(control);
            }
        }

        if (small.isEmpty()) {
            return List.of();
        }
        return List.of(finding()
                .selector(firstSelector)
                .snippet(firstSnippet)
                .elementCount(small.size())
                .measured("smallest", smallestDetail)
                .measured("minimum", MINIMUM)
                .measured("controls", small.size())
                .measured("selectors", small.subList(0, Math.min(5, small.size())))
                .message(small.size() + " control(s) declare a box smaller than 24 by 24 CSS px.")
                .build());
    }

    private static boolean isInlineTextLink(AuditContext context, Element link, Map<String, String> style) {
        String display = style.getOrDefault("display", "inline").toLowerCase(Locale.ROOT);
        boolean blockLike = display.contains("block") || display.contains("flex") || display.contains("grid")
                || display.contains("inline-block");
        if (blockLike) {
            return false;
        }
        Element parent = link.parent();
        if (parent == null) {
            return false;
        }
        if (!TEXT_FLOW.contains(parent.tagName().toLowerCase(Locale.ROOT))) {
            return false;
        }
        return parent.text().length() > link.text().length();
    }

    private static double declaredSize(Map<String, String> style, String property, double fontSize, boolean vertical) {
        String raw = style.get(property);
        double base = 0;
        if (raw != null) {
            String value = raw.replace("!important", "").trim().toLowerCase(Locale.ROOT);
            if (value.endsWith("px")) {
                try {
                    base = Double.parseDouble(value.substring(0, value.length() - 2));
                } catch (NumberFormatException ignored) {
                    base = 0;
                }
            } else if (value.endsWith("rem")) {
                try {
                    base = Double.parseDouble(value.substring(0, value.length() - 3)) * 16;
                } catch (NumberFormatException ignored) {
                    base = 0;
                }
            }
        }
        String padding = style.get(vertical ? "padding" : "padding");
        double paddingSum = paddingSum(style, vertical);
        double borderSum = borderSum(style, vertical);
        if (base > 0) {
            return base + paddingSum + borderSum;
        }
        if (!vertical) {
            // An unset width on a link or button follows its content; not measurable here.
            return 0;
        }
        String lineHeight = style.get("line-height");
        double line = fontSize * 1.4;
        if (lineHeight != null && lineHeight.endsWith("px")) {
            try {
                line = Double.parseDouble(lineHeight.replace("px", "").trim());
            } catch (NumberFormatException ignored) {
                line = fontSize * 1.4;
            }
        }
        return line + paddingSum + borderSum;
    }

    private static double paddingSum(Map<String, String> style, boolean vertical) {
        String shorthand = style.get("padding");
        if (shorthand != null) {
            String[] parts = shorthand.replace("!important", "").trim().split("\\s+");
            try {
                return switch (parts.length) {
                    case 1 -> (vertical ? 2 : 2) * px(parts[0]);
                    case 2 -> (vertical ? 2 : 2) * px(vertical ? parts[0] : parts[1]);
                    case 3 -> vertical ? px(parts[0]) + px(parts[2]) : 2 * px(parts[1]);
                    default -> vertical ? px(parts[0]) + px(parts[2]) : px(parts[1]) + px(parts[3]);
                };
            } catch (NumberFormatException ignored) {
                return 0;
            }
        }
        double total = 0;
        total += pxOrZero(style.get(vertical ? "padding-top" : "padding-left"));
        total += pxOrZero(style.get(vertical ? "padding-bottom" : "padding-right"));
        return total;
    }

    private static double borderSum(Map<String, String> style, boolean vertical) {
        String shorthand = style.get("border");
        double width = 0;
        if (shorthand != null) {
            for (String token : shorthand.split("\\s+")) {
                if (token.endsWith("px")) {
                    width = pxOrZero(token);
                    break;
                }
            }
        }
        double total = pxOrZero(style.get(vertical ? "border-top-width" : "border-left-width"))
                + pxOrZero(style.get(vertical ? "border-bottom-width" : "border-right-width"));
        return total + (width * 2);
    }

    private static double px(String token) {
        String value = token.replace("!important", "").trim();
        if (value.endsWith("px")) {
            return Double.parseDouble(value.substring(0, value.length() - 2));
        }
        if (value.endsWith("rem")) {
            return Double.parseDouble(value.substring(0, value.length() - 3)) * 16;
        }
        if (value.equals("0")) {
            return 0;
        }
        throw new NumberFormatException("not a pixel value: " + value);
    }

    private static double pxOrZero(String token) {
        if (token == null) {
            return 0;
        }
        try {
            return px(token);
        } catch (NumberFormatException error) {
            return 0;
        }
    }
}
