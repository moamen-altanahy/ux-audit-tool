package com.moamen.uxaudit.core;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.jsoup.nodes.Document;
import org.jsoup.nodes.Element;
import org.jsoup.select.Elements;

/** Everything a rule needs about the document under audit. */
public final class AuditContext {

    private final Document document;
    private final StyleResolver styles;
    private final String viewport;
    private final List<Element> elements;

    public AuditContext(Document document, String viewport) {
        this.document = document;
        this.viewport = viewport == null ? "desktop" : viewport;
        StringBuilder css = new StringBuilder();
        for (Element style : document.select("style")) {
            css.append(style.data()).append('\n');
        }
        for (Element link : document.select("link[rel=stylesheet]")) {
            // The engine analyses the document it was handed; it does not fetch
            // external assets, so a linked sheet is reported as not applied.
            css.append('\n');
            link.attr("data-uxaudit-external", "true");
        }
        this.styles = new StyleResolver(css.toString());
        this.elements = new ArrayList<>(document.getAllElements());
    }

    public Document document() {
        return document;
    }

    public StyleResolver styles() {
        return styles;
    }

    public String viewport() {
        return viewport;
    }

    public boolean isMobile() {
        return "mobile".equalsIgnoreCase(viewport);
    }

    public List<Element> elements() {
        return elements;
    }

    public int elementCount() {
        return elements.size();
    }

    public Elements select(String query) {
        return document.select(query);
    }

    public String describe(Element element) {
        if (element == null) {
            return null;
        }
        java.util.List<String> parts = new java.util.ArrayList<>();
        Element current = element;
        while (current != null && parts.size() < 4) {
            String tag = current.tagName().toLowerCase(Locale.ROOT);
            if (tag.equals("#root") || tag.equals("html")) {
                break;
            }
            StringBuilder part = new StringBuilder(tag);
            if (!current.id().isEmpty()) {
                part.append('#').append(current.id());
            } else if (!current.classNames().isEmpty()) {
                part.append('.').append(current.classNames().iterator().next());
            } else {
                int position = 0;
                int sameTag = 0;
                for (Element sibling : current.parent() == null ? java.util.List.<Element>of() : current.parent().children()) {
                    if (sibling.tagName().equals(current.tagName())) {
                        sameTag++;
                        if (sibling == current) {
                            position = sameTag;
                        }
                    }
                }
                if (sameTag > 1) {
                    part.append(":nth-of-type(").append(position).append(')');
                }
            }
            parts.add(0, part.toString());
            current = current.parent();
        }
        return String.join(" > ", parts);
    }

    public String snippet(Element element) {
        if (element == null) {
            return null;
        }
        String html = element.outerHtml();
        String singleLine = html.replaceAll("\\s+", " ").trim();
        return singleLine.length() > 220 ? singleLine.substring(0, 217) + "..." : singleLine;
    }

    public static String ownText(Element element) {
        StringBuilder text = new StringBuilder();
        for (org.jsoup.nodes.Node node : element.childNodes()) {
            if (node instanceof org.jsoup.nodes.TextNode textNode) {
                text.append(textNode.text()).append(' ');
            }
        }
        return text.toString().trim();
    }
}
