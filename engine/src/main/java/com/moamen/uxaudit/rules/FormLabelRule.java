package com.moamen.uxaudit.rules;

import com.moamen.uxaudit.core.AuditContext;
import com.moamen.uxaudit.core.Finding;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import org.jsoup.nodes.Element;

/** Form fields with no programmatic name: no label, no aria-label, no title. */
public final class FormLabelRule implements Rule {

    private static final Set<String> SKIP_TYPES = Set.of(
            "hidden", "submit", "button", "reset", "image");

    @Override
    public String id() {
        return "form-label";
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
        return "3.3.2";
    }

    @Override
    public List<Finding> evaluate(AuditContext context) {
        List<Element> unlabelled = new ArrayList<>();
        int placeholderOnly = 0;

        for (Element field : context.select("input, select, textarea")) {
            String type = field.attr("type").toLowerCase(Locale.ROOT);
            if (field.tagName().equalsIgnoreCase("input") && SKIP_TYPES.contains(type)) {
                continue;
            }
            if (hasLabel(context, field)) {
                continue;
            }
            unlabelled.add(field);
            if (!field.attr("placeholder").isBlank()) {
                placeholderOnly++;
            }
        }

        if (unlabelled.isEmpty()) {
            return List.of();
        }
        List<String> selectors = new ArrayList<>();
        for (int i = 0; i < Math.min(unlabelled.size(), 5); i++) {
            selectors.add(context.describe(unlabelled.get(i)));
        }
        return List.of(finding()
                .selector(context.describe(unlabelled.get(0)))
                .snippet(context.snippet(unlabelled.get(0)))
                .elementCount(unlabelled.size())
                .measured("fields", unlabelled.size())
                .measured("placeholderOnly", placeholderOnly)
                .measured("selectors", selectors)
                .message(unlabelled.size() + " form field(s) have no accessible name"
                        + (placeholderOnly > 0 ? ", " + placeholderOnly + " of them rely on a placeholder alone" : "")
                        + ".")
                .build());
    }

    private static boolean hasLabel(AuditContext context, Element field) {
        String ariaLabel = field.attr("aria-label").strip();
        if (!ariaLabel.isEmpty()) {
            return true;
        }
        String labelledBy = field.attr("aria-labelledby").strip();
        if (!labelledBy.isEmpty() && !context.select("#" + labelledBy.split("\\s+")[0]).isEmpty()) {
            return true;
        }
        if (!field.attr("title").strip().isEmpty()) {
            return true;
        }
        String id = field.id();
        if (!id.isEmpty()) {
            for (Element label : context.select("label[for=" + id + "]")) {
                if (!label.text().isBlank()) {
                    return true;
                }
            }
        }
        Element parent = field.parent();
        int guard = 0;
        while (parent != null && guard < 3) {
            if (parent.tagName().equalsIgnoreCase("label") && !parent.text().isBlank()) {
                return true;
            }
            parent = parent.parent();
            guard++;
        }
        return false;
    }
}
