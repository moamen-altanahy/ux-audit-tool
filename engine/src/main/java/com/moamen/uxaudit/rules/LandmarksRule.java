package com.moamen.uxaudit.rules;

import com.moamen.uxaudit.core.AuditContext;
import com.moamen.uxaudit.core.Finding;
import java.util.List;
import org.jsoup.nodes.Element;

/** Bypass blocks: a main landmark and a skip link, so the keyboard does not walk the menu twice. */
public final class LandmarksRule implements Rule {

    @Override
    public String id() {
        return "landmarks";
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
        return "2.4.1";
    }

    @Override
    public List<Finding> evaluate(AuditContext context) {
        boolean hasMain = context.document().selectFirst("main") != null
                || context.document().selectFirst("[role=main]") != null;
        boolean hasSkipLink = false;
        for (Element link : context.select("a[href^=#]")) {
            String text = link.text().toLowerCase(java.util.Locale.ROOT);
            if (text.contains("skip") || text.contains("jump to")) {
                hasSkipLink = true;
                break;
            }
        }
        if (hasMain && hasSkipLink) {
            return List.of();
        }
        return List.of(finding()
                .selector(hasMain ? "body > a[href^=#]" : "body")
                .measured("mainLandmark", hasMain)
                .measured("skipLink", hasSkipLink)
                .message((hasMain ? "" : "No main landmark. ")
                        + (hasSkipLink ? "" : "No skip link before the navigation."))
                .build());
    }
}
