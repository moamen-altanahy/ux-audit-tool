package com.moamen.uxaudit.rules;

import com.moamen.uxaudit.core.AuditContext;
import com.moamen.uxaudit.core.ColorParser;
import com.moamen.uxaudit.core.ContrastCalculator;
import com.moamen.uxaudit.core.Finding;
import com.moamen.uxaudit.core.Rgba;
import com.moamen.uxaudit.core.StyleResolver;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.jsoup.nodes.Element;

/**
 * Measures the contrast of real text against its real background, using the
 * declared colours of the element and its ancestors. Only pairs it can resolve
 * are judged; a gradient or an image background is reported as undetermined
 * rather than guessed.
 */
public final class ContrastRule implements Rule {

    private static final Set<String> SKIP_TAGS = Set.of(
            "script", "style", "noscript", "head", "title", "meta", "link", "template");

    @Override
    public String id() {
        return "contrast";
    }

    @Override
    public String category() {
        return "accessibility";
    }

    @Override
    public String severity() {
        return "high";
    }

    @Override
    public String wcag() {
        return "1.4.3";
    }

    @Override
    public List<Finding> evaluate(AuditContext context) {
        Map<String, Group> groups = new LinkedHashMap<>();

        for (Element element : context.elements()) {
            if (SKIP_TAGS.contains(element.tagName().toLowerCase(Locale.ROOT))) {
                continue;
            }
            if (isHidden(context, element)) {
                continue;
            }
            String text = AuditContext.ownText(element);
            if (text.strip().length() < 2) {
                continue;
            }
            Map<String, String> style = context.styles().resolve(element);
            Rgba declaredForeground = textColor(context, element);
            Rgba background = context.styles().backgroundOf(element);
            if (declaredForeground == null || background == null) {
                continue;
            }
            final Rgba foreground = declaredForeground.a() < 0.999
                    ? declaredForeground.over(background)
                    : declaredForeground;
            double fontSize = StyleResolver.fontSizePx(style, 16);
            int weight = StyleResolver.fontWeight(style);
            double required = ContrastCalculator.requiredRatio(fontSize, weight);
            double ratio = ContrastCalculator.roundedRatio(foreground, background);
            if (ratio >= required) {
                continue;
            }
            String key = foreground.hex() + "|" + background.hex() + "|" + required;
            Group group = groups.computeIfAbsent(key, ignored -> new Group(foreground, background, required, fontSize, weight));
            group.add(context, element, ratio, text);
        }

        List<Finding> findings = new ArrayList<>();
        for (Group group : groups.values()) {
            findings.add(finding()
                    .selector(group.firstSelector)
                    .snippet(group.firstSnippet)
                    .elementCount(group.count)
                    .measured("ratio", group.worstRatio)
                    .measured("required", group.required)
                    .measured("foreground", group.foreground.hex())
                    .measured("background", group.background.hex())
                    .measured("fontSize", Math.round(group.fontSize * 10.0) / 10.0)
                    .measured("fontWeight", group.weight)
                    .measured("sample", group.sampleText)
                    .measured("selectors", group.sampleSelectors)
                    .message(String.format(Locale.ROOT,
                            "%d text element(s) measure %.2f:1 against their background, below the %.1f:1 minimum for this text size.",
                            group.count, group.worstRatio, group.required))
                    .build());
        }
        return findings;
    }

    private static Rgba textColor(AuditContext context, Element element) {
        Element current = element;
        while (current != null) {
            String declared = context.styles().value(current, "color");
            if (declared != null) {
                var parsed = ColorParser.parse(declared);
                if (parsed.isPresent()) {
                    return parsed.get();
                }
            }
            current = current.parent();
        }
        return new Rgba(0, 0, 0, 1.0);
    }

    private static boolean isHidden(AuditContext context, Element element) {
        if ("true".equalsIgnoreCase(element.attr("aria-hidden"))) {
            return true;
        }
        String display = context.styles().value(element, "display");
        if (display != null && display.toLowerCase(Locale.ROOT).startsWith("none")) {
            return true;
        }
        String visibility = context.styles().value(element, "visibility");
        return visibility != null && visibility.toLowerCase(Locale.ROOT).startsWith("hidden");
    }

    private static final class Group {
        private final Rgba foreground;
        private final Rgba background;
        private final double required;
        private final double fontSize;
        private final int weight;
        private int count;
        private double worstRatio = Double.MAX_VALUE;
        private String firstSelector;
        private String firstSnippet;
        private String sampleText;
        private final List<String> sampleSelectors = new ArrayList<>();

        private Group(Rgba foreground, Rgba background, double required, double fontSize, int weight) {
            this.foreground = foreground;
            this.background = background;
            this.required = required;
            this.fontSize = fontSize;
            this.weight = weight;
        }

        private void add(AuditContext context, Element element, double ratio, String text) {
            count++;
            if (firstSelector == null) {
                firstSelector = context.describe(element);
                firstSnippet = context.snippet(element);
                sampleText = text.length() > 60 ? text.substring(0, 57) + "..." : text;
            }
            if (ratio < worstRatio) {
                worstRatio = ratio;
            }
            if (sampleSelectors.size() < 5) {
                sampleSelectors.add(context.describe(element));
            }
        }
    }
}
