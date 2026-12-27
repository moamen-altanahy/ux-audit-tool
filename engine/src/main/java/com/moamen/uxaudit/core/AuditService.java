package com.moamen.uxaudit.core;

import com.moamen.uxaudit.rules.Rule;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;
import org.jsoup.Jsoup;
import org.jsoup.nodes.Document;
import org.springframework.stereotype.Service;

/** Runs every rule over one document and assembles the response payload. */
@Service
public class AuditService {

    private static final int MAX_FINDINGS_PER_RULE = 12;
    private static final int MAX_BODY_CHARS = 4_000_000;

    private final List<Rule> rules;
    private final String version;
    private final AtomicLong runs = new AtomicLong();

    public AuditService(List<Rule> rules, org.springframework.core.env.Environment environment) {
        this.rules = new ArrayList<>(rules);
        this.rules.sort(Comparator.comparing(Rule::id));
        this.version = environment.getProperty("engine.version", "1.0.0");
    }

    public List<Rule> rules() {
        return rules;
    }

    public String version() {
        return version;
    }

    public long runCount() {
        return runs.get();
    }

    public AuditResult audit(String url, String html, String viewport) {
        if (html == null || html.isBlank()) {
            throw new IllegalArgumentException("html is required");
        }
        if (html.length() > MAX_BODY_CHARS) {
            throw new IllegalArgumentException("html exceeds the 4 MB engine limit");
        }
        long started = System.nanoTime();
        Document document = Jsoup.parse(html, url == null ? "" : url);
        AuditContext context = new AuditContext(document, viewport);

        List<Finding> findings = new ArrayList<>();
        boolean truncated = false;
        for (Rule rule : rules) {
            List<Finding> produced;
            try {
                produced = rule.evaluate(context);
            } catch (RuntimeException error) {
                produced = List.of();
            }
            if (produced.size() > MAX_FINDINGS_PER_RULE) {
                truncated = true;
                produced = produced.subList(0, MAX_FINDINGS_PER_RULE);
            }
            findings.addAll(produced);
        }
        findings.sort(Comparator
                .comparingInt((Finding finding) -> severityRank(finding.severity()))
                .thenComparing(Finding::ruleId));

        runs.incrementAndGet();
        int durationMs = (int) ((System.nanoTime() - started) / 1_000_000);
        return new AuditResult(findings, new Meta(
                context.elementCount(), rules.size(), durationMs, version, truncated, Map.of(
                        "viewport", context.viewport(),
                        "documentsParsed", 1)));
    }

    private static int severityRank(String severity) {
        return switch (severity) {
            case "high" -> 0;
            case "medium" -> 1;
            default -> 2;
        };
    }

    public record AuditResult(List<Finding> findings, Meta meta) {
    }

    public record Meta(int elementsScanned, int rulesRun, int durationMs, String engineVersion,
                       boolean truncated, Map<String, Object> extra) {
    }
}
