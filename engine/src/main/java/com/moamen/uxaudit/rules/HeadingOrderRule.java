package com.moamen.uxaudit.rules;

import com.moamen.uxaudit.core.AuditContext;
import com.moamen.uxaudit.core.Finding;
import java.util.ArrayList;
import java.util.List;
import org.jsoup.nodes.Element;
import org.jsoup.select.Elements;

/** Heading structure: a missing h1, more than one, or a skipped level. */
public final class HeadingOrderRule implements Rule {

    @Override
    public String id() {
        return "heading-order";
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
        return "1.3.1";
    }

    @Override
    public List<Finding> evaluate(AuditContext context) {
        Elements headings = context.select("h1, h2, h3, h4, h5, h6");
        List<Finding> findings = new ArrayList<>();
        if (headings.isEmpty()) {
            return findings;
        }

        int h1Count = 0;
        for (Element heading : headings) {
            if (heading.tagName().equalsIgnoreCase("h1")) {
                h1Count++;
            }
        }
        if (h1Count == 0) {
            findings.add(finding()
                    .selector(context.describe(headings.get(0)))
                    .snippet(context.snippet(headings.get(0)))
                    .elementCount(headings.size())
                    .measured("h1", 0)
                    .measured("headings", headings.size())
                    .message("The page has " + headings.size() + " headings and no h1, so it never states its own subject.")
                    .build());
        } else if (h1Count > 1) {
            findings.add(finding()
                    .selector(context.describe(headings.get(0)))
                    .snippet(context.snippet(headings.get(0)))
                    .elementCount(h1Count)
                    .measured("h1", h1Count)
                    .message(h1Count + " h1 elements compete for the same page subject.")
                    .build());
        }

        int previous = 0;
        int skips = 0;
        String firstSkipSelector = null;
        String firstSkipSnippet = null;
        List<String> examples = new ArrayList<>();
        for (Element heading : headings) {
            int level = Integer.parseInt(heading.tagName().substring(1));
            if (previous > 0 && level > previous + 1) {
                skips++;
                if (firstSkipSelector == null) {
                    firstSkipSelector = context.describe(heading);
                    firstSkipSnippet = context.snippet(heading);
                }
                if (examples.size() < 5) {
                    examples.add("h" + previous + " to h" + level + " at " + context.describe(heading));
                }
            }
            previous = level;
        }
        if (skips > 0) {
            findings.add(finding()
                    .selector(firstSkipSelector)
                    .snippet(firstSkipSnippet)
                    .elementCount(skips)
                    .measured("skips", skips)
                    .measured("examples", examples)
                    .message(skips + " heading level(s) jump past a level, so the outline reads with gaps.")
                    .build());
        }
        return findings;
    }
}
