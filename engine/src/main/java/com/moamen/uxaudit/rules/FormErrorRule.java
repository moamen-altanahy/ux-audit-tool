package com.moamen.uxaudit.rules;

import com.moamen.uxaudit.core.AuditContext;
import com.moamen.uxaudit.core.Finding;
import java.util.ArrayList;
import java.util.List;
import org.jsoup.nodes.Element;

/** Forms with no way to announce or describe an error. */
public final class FormErrorRule implements Rule {

    @Override
    public String id() {
        return "form-error";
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
        return "3.3.1";
    }

    @Override
    public List<Finding> evaluate(AuditContext context) {
        List<String> withoutErrorWiring = new ArrayList<>();
        List<String> selectors = new ArrayList<>();
        String firstSnippet = null;

        for (Element form : context.select("form")) {
            if (!form.select("input, select, textarea").isEmpty()) {
                boolean wired = !form.select("[role=alert], [aria-live], [aria-invalid=true], .error, .error-message, .field-error, .form-error").isEmpty();
                boolean described = !form.select("input[aria-describedby], select[aria-describedby], textarea[aria-describedby]").isEmpty();
                if (!wired && !described) {
                    withoutErrorWiring.add(context.describe(form));
                    if (selectors.size() < 5) {
                        selectors.add(context.describe(form));
                    }
                    if (firstSnippet == null) {
                        firstSnippet = context.snippet(form);
                    }
                }
            }
        }

        if (withoutErrorWiring.isEmpty()) {
            return List.of();
        }
        return List.of(finding()
                .selector(withoutErrorWiring.get(0))
                .snippet(firstSnippet)
                .elementCount(withoutErrorWiring.size())
                .measured("forms", withoutErrorWiring.size())
                .measured("selectors", selectors)
                .message(withoutErrorWiring.size()
                        + " form(s) have no alert region, no aria-invalid and no described-by wiring, so a failed submit is silent to a screen reader.")
                .build());
    }
}
