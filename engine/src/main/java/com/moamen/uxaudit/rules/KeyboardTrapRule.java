package com.moamen.uxaudit.rules;

import com.moamen.uxaudit.core.AuditContext;
import com.moamen.uxaudit.core.Finding;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.jsoup.nodes.Element;

/**
 * Keyboard traps and focus-order traps: positive tabindex, focusable elements
 * hidden from assistive tech, dialogs that never say they are modal, several
 * autofocus targets, and a stylesheet that removes the focus ring.
 */
public final class KeyboardTrapRule implements Rule {

    private static final String FOCUSABLE =
            "a[href], button, input, select, textarea, [tabindex], [contenteditable=true]";

    @Override
    public String id() {
        return "keyboard-trap";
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
        return "2.1.2";
    }

    @Override
    public List<Finding> evaluate(AuditContext context) {
        List<Finding> findings = new ArrayList<>();

        List<String> positiveTabindex = new ArrayList<>();
        for (Element element : context.select("[tabindex]")) {
            String raw = element.attr("tabindex").trim();
            try {
                if (Integer.parseInt(raw) > 0) {
                    positiveTabindex.add(context.describe(element) + " (tabindex=" + raw + ")");
                }
            } catch (NumberFormatException ignored) {
                // A non-numeric tabindex is ignored by browsers too.
            }
        }
        if (!positiveTabindex.isEmpty()) {
            findings.add(finding()
                    .selector(positiveTabindex.get(0))
                    .elementCount(positiveTabindex.size())
                    .measured("elements", positiveTabindex.size())
                    .measured("examples", positiveTabindex.subList(0, Math.min(5, positiveTabindex.size())))
                    .message("Positive tabindex values force a custom tab order that almost never matches the visual one.")
                    .build());
        }

        List<String> hiddenButFocusable = new ArrayList<>();
        for (Element hidden : context.select("[aria-hidden=true]")) {
            for (Element focusable : hidden.select(FOCUSABLE)) {
                if (hiddenButFocusable.size() < 20) {
                    hiddenButFocusable.add(context.describe(focusable));
                }
            }
        }
        if (!hiddenButFocusable.isEmpty()) {
            findings.add(finding()
                    .selector(hiddenButFocusable.get(0))
                    .elementCount(hiddenButFocusable.size())
                    .measured("elements", hiddenButFocusable.size())
                    .measured("examples", hiddenButFocusable.subList(0, Math.min(5, hiddenButFocusable.size())))
                    .message("Focusable elements sit inside an aria-hidden region, so the keyboard goes where the screen reader says nothing.")
                    .build());
        }

        List<String> nonModalDialogs = new ArrayList<>();
        for (Element dialog : context.select("[role=dialog], [role=alertdialog], dialog")) {
            if (!"true".equalsIgnoreCase(dialog.attr("aria-modal"))) {
                nonModalDialogs.add(context.describe(dialog));
            }
        }
        if (!nonModalDialogs.isEmpty()) {
            findings.add(finding()
                    .selector(nonModalDialogs.get(0))
                    .elementCount(nonModalDialogs.size())
                    .measured("dialogs", nonModalDialogs.size())
                    .measured("examples", nonModalDialogs.subList(0, Math.min(5, nonModalDialogs.size())))
                    .message("Dialogs without aria-modal leave the rest of the page in the tab order.")
                    .build());
        }

        int autofocus = context.select("[autofocus]").size();
        if (autofocus > 1) {
            findings.add(finding()
                    .selector(context.describe(context.select("[autofocus]").get(0)))
                    .elementCount(autofocus)
                    .measured("autofocus", autofocus)
                    .message("More than one element asks for autofocus, so the landing point is unpredictable.")
                    .build());
        }

        boolean removesOutline = context.document().select("style").stream()
                .map(Element::data)
                .anyMatch(css -> {
                    String compact = css.replaceAll("\\s+", " ").toLowerCase(Locale.ROOT);
                    return (compact.contains("outline: none") || compact.contains("outline:none")
                            || compact.contains("outline: 0") || compact.contains("outline:0"))
                            && !compact.contains(":focus-visible");
                });
        if (removesOutline) {
            findings.add(finding()
                    .selector("style")
                    .measured("outlineRemoved", true)
                    .measured("focusVisibleAlternative", false)
                    .message("The stylesheet removes the focus outline without providing a visible replacement.")
                    .build());
        }
        return findings;
    }
}
