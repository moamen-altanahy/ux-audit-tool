package com.moamen.uxaudit.rules;

import com.moamen.uxaudit.core.AuditContext;
import com.moamen.uxaudit.core.Finding;
import java.util.List;
import java.util.Locale;
import org.jsoup.nodes.Element;

/** Pinch zoom blocked by the viewport meta tag. */
public final class ViewportZoomRule implements Rule {

    @Override
    public String id() {
        return "viewport-zoom";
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
        return "1.4.4";
    }

    @Override
    public List<Finding> evaluate(AuditContext context) {
        Element viewport = context.document().selectFirst("meta[name=viewport]");
        if (viewport == null) {
            return List.of(finding()
                    .selector("head > meta[name=viewport]")
                    .measured("viewport", "missing")
                    .message("No viewport meta tag, so the page has no mobile layout to zoom into.")
                    .build());
        }
        String content = viewport.attr("content").toLowerCase(Locale.ROOT);
        boolean userScalableNo = content.replace(" ", "").contains("user-scalable=no");
        Double maximumScale = null;
        for (String part : content.split(",")) {
            String token = part.trim();
            if (token.startsWith("maximum-scale")) {
                try {
                    maximumScale = Double.parseDouble(token.split("=")[1].trim());
                } catch (NumberFormatException | ArrayIndexOutOfBoundsException ignored) {
                    maximumScale = null;
                }
            }
        }
        boolean scaleCapped = maximumScale != null && maximumScale < 5.0;
        if (!userScalableNo && !scaleCapped) {
            return List.of();
        }
        return List.of(finding()
                .selector("head > meta[name=viewport]")
                .snippet(viewport.outerHtml())
                .measured("content", viewport.attr("content"))
                .measured("userScalableDisabled", userScalableNo)
                .measured("maximumScale", maximumScale)
                .message(userScalableNo
                        ? "The viewport sets user-scalable=no, which blocks pinch zoom."
                        : "maximum-scale caps zoom at " + maximumScale + "x.")
                .build());
    }
}
