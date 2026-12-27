package com.moamen.uxaudit.rules;

import com.moamen.uxaudit.core.AuditContext;
import com.moamen.uxaudit.core.Finding;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.jsoup.nodes.Element;

/** Images without usable alt text: missing, empty on a content image, or a file name. */
public final class ImageAltRule implements Rule {

    @Override
    public String id() {
        return "image-alt";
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
        return "1.1.1";
    }

    @Override
    public List<Finding> evaluate(AuditContext context) {
        List<Element> missing = new ArrayList<>();
        List<Element> emptyOnContent = new ArrayList<>();
        List<Element> filenames = new ArrayList<>();

        for (Element image : context.select("img")) {
            if ("true".equalsIgnoreCase(image.attr("aria-hidden"))) {
                continue;
            }
            String role = image.attr("role").toLowerCase(Locale.ROOT);
            boolean decorativeRole = role.equals("presentation") || role.equals("none");
            if (!image.hasAttr("alt")) {
                missing.add(image);
                continue;
            }
            String alt = image.attr("alt").strip();
            if (alt.isEmpty()) {
                if (!decorativeRole) {
                    emptyOnContent.add(image);
                }
                continue;
            }
            if (looksLikeFilename(alt)) {
                filenames.add(image);
            }
        }

        List<Finding> findings = new ArrayList<>();
        if (!missing.isEmpty()) {
            findings.add(build(context, missing, "The alt attribute is missing entirely", "missing"));
        }
        if (!emptyOnContent.isEmpty()) {
            findings.add(build(context, emptyOnContent, "alt is empty on an image that carries content", "empty"));
        }
        if (!filenames.isEmpty()) {
            findings.add(build(context, filenames, "alt repeats the file name instead of describing the image", "filename"));
        }
        return findings;
    }

    private Finding build(AuditContext context, List<Element> images, String why, String kind) {
        List<String> selectors = new ArrayList<>();
        for (int i = 0; i < Math.min(images.size(), 5); i++) {
            selectors.add(context.describe(images.get(i)));
        }
        return finding()
                .selector(context.describe(images.get(0)))
                .snippet(context.snippet(images.get(0)))
                .elementCount(images.size())
                .measured("images", images.size())
                .measured("kind", kind)
                .measured("selectors", selectors)
                .message(images.size() + " image(s): " + why + ".")
                .build();
    }

    private static boolean looksLikeFilename(String alt) {
        String value = alt.toLowerCase(Locale.ROOT);
        return value.matches(".*\\.(jpe?g|png|gif|webp|svg|avif|bmp)$")
                || value.matches("^(img|image|dsc|photo|screenshot)[-_ ]?\\d+.*")
                || value.contains("_")
                && value.split("_").length > 2
                && !value.contains(" ");
    }
}
