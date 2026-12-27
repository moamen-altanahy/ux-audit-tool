package com.moamen.uxaudit.rules;

import com.moamen.uxaudit.core.AuditContext;
import com.moamen.uxaudit.core.Finding;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.jsoup.nodes.Element;

/** Repeated, context-free link text: "read more", "click here", "learn more". */
public final class LinkPurposeRule implements Rule {

    private static final Set<String> GENERIC = Set.of(
            "read more", "more", "click here", "here", "learn more", "details", "see more",
            "read", "continue", "link", "this link", "go");

    @Override
    public String id() {
        return "link-purpose";
    }

    @Override
    public String category() {
        return "ux";
    }

    @Override
    public String severity() {
        return "low";
    }

    @Override
    public String wcag() {
        return "2.4.4";
    }

    @Override
    public List<Finding> evaluate(AuditContext context) {
        Map<String, List<Element>> byText = new LinkedHashMap<>();
        List<Element> nameless = new ArrayList<>();

        for (Element link : context.select("a[href]")) {
            String label = link.text().strip().toLowerCase(Locale.ROOT).replaceAll("[.…]+$", "").trim();
            boolean hasAccessibleName = !label.isEmpty()
                    || !link.attr("aria-label").strip().isEmpty()
                    || !link.attr("title").strip().isEmpty()
                    || !link.select("img[alt]").isEmpty();
            if (!hasAccessibleName) {
                nameless.add(link);
                continue;
            }
            if (GENERIC.contains(label)) {
                byText.computeIfAbsent(label, ignored -> new ArrayList<>()).add(link);
            }
        }

        List<Finding> findings = new ArrayList<>();
        for (Map.Entry<String, List<Element>> entry : byText.entrySet()) {
            if (entry.getValue().size() < 2) {
                continue;
            }
            List<String> selectors = new ArrayList<>();
            for (int i = 0; i < Math.min(entry.getValue().size(), 5); i++) {
                selectors.add(context.describe(entry.getValue().get(i)));
            }
            findings.add(finding()
                    .selector(context.describe(entry.getValue().get(0)))
                    .snippet(context.snippet(entry.getValue().get(0)))
                    .elementCount(entry.getValue().size())
                    .measured("linkText", entry.getKey())
                    .measured("occurrences", entry.getValue().size())
                    .measured("selectors", selectors)
                    .message(entry.getValue().size() + " links read \"" + entry.getKey()
                            + "\" and say nothing about where each one goes.")
                    .build());
        }
        if (!nameless.isEmpty()) {
            findings.add(finding()
                    .selector(context.describe(nameless.get(0)))
                    .snippet(context.snippet(nameless.get(0)))
                    .elementCount(nameless.size())
                    .measured("links", nameless.size())
                    .message(nameless.size() + " link(s) have no accessible name at all.")
                    .build());
        }
        return findings;
    }
}
