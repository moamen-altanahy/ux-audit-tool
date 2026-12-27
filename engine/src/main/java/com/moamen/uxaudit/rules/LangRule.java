package com.moamen.uxaudit.rules;

import com.moamen.uxaudit.core.AuditContext;
import com.moamen.uxaudit.core.Finding;
import java.util.List;
import org.jsoup.nodes.Element;

/** The page language must be declared so a screen reader picks the right voice. */
public final class LangRule implements Rule {

    @Override
    public String id() {
        return "lang-attribute";
    }

    @Override
    public String category() {
        return "accessibility";
    }

    @Override
    public String severity() {
        return "low";
    }

    @Override
    public String wcag() {
        return "3.1.1";
    }

    @Override
    public List<Finding> evaluate(AuditContext context) {
        Element html = context.document().selectFirst("html");
        if (html == null) {
            return List.of();
        }
        String lang = html.attr("lang").strip();
        if (!lang.isEmpty()) {
            return List.of();
        }
        String compact = html.outerHtml().replaceAll("\\s+", " ");
        String snippet = compact.length() > 160 ? compact.substring(0, 157) + "..." : compact;
        return List.of(finding()
                .selector("html")
                .snippet(snippet)
                .measured("lang", "missing")
                .message("The html element has no lang attribute, so the reading voice is a guess.")
                .build());
    }
}
