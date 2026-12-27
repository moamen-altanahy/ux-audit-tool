package com.moamen.uxaudit.core;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.jsoup.Jsoup;
import org.jsoup.nodes.Document;
import org.jsoup.nodes.Element;
import org.junit.jupiter.api.Test;

class StyleResolverTest {

    private static Document parse(String html) {
        return Jsoup.parse(html);
    }

    @Test
    void parsesRulesAndDeclarations() {
        List<CssParser.CssRule> rules = CssParser.parse("""
                /* a comment */
                .nav a { color: #fff; background-color: #f26b21 }
                a, button { padding: 4px }
                @media (max-width: 600px) { .nav a { font-size: 12px } }
                """);
        assertThat(rules).hasSizeGreaterThanOrEqualTo(4);
        assertThat(rules).anyMatch(rule -> rule.selector().equals(".nav a"));
        assertThat(rules).anyMatch(rule -> rule.declarations().getOrDefault("font-size", "").equals("12px"));
    }

    @Test
    void specificityOrdersLaterRulesFirst() {
        Document document = parse("<html><body><div class=\"nav\"><a id=\"give\" class=\"btn\" href=\"/give\">Give</a></div></body></html>");
        String css = """
                a { color: #000000; }
                .btn { color: #111111; }
                #give { color: #222222; }
                """;
        StyleResolver resolver = new StyleResolver(css);
        Element link = document.selectFirst("a");
        assertThat(resolver.value(link, "color")).isEqualTo("#222222");
    }

    @Test
    void inlineStyleWins() {
        Document document = parse("<html><body><a style=\"color: #ff0000\" href=\"/\">x</a></body></html>");
        StyleResolver resolver = new StyleResolver("a { color: #000000; }");
        assertThat(resolver.value(document.selectFirst("a"), "color")).isEqualTo("#ff0000");
    }

    @Test
    void backgroundWalksUpTheTree() {
        Document document = parse("""
                <html><body>
                  <div class="nav"><a href="/">Home</a></div>
                </body></html>
                """);
        StyleResolver resolver = new StyleResolver(".nav { background-color: #f26b21; }");
        Rgba background = resolver.backgroundOf(document.selectFirst("a"));
        assertThat(background.hex()).isEqualTo("#f26b21");
    }

    @Test
    void defaultBackgroundIsWhite() {
        Document document = parse("<html><body><p>text</p></body></html>");
        StyleResolver resolver = new StyleResolver("");
        assertThat(resolver.backgroundOf(document.selectFirst("p")).hex()).isEqualTo("#ffffff");
    }

    @Test
    void pseudoClassRulesAreNotAppliedAsRestingState() {
        Document document = parse("<html><body><a href=\"/\">x</a></body></html>");
        StyleResolver resolver = new StyleResolver("a:hover { color: #123456; }");
        assertThat(resolver.value(document.selectFirst("a"), "color")).isNull();
    }

    @Test
    void selectorMatchingHandlesDescendantAndChild() {
        Document document = parse("<html><body><nav><ul><li><a href=\"/\">x</a></li></ul></nav></body></html>");
        Element link = document.selectFirst("a");
        assertThat(SelectorMatcher.matches("nav a", link)).isTrue();
        assertThat(SelectorMatcher.matches("nav > a", link)).isFalse();
        assertThat(SelectorMatcher.matches("body > nav", link.parent().parent().parent())).isTrue();
        assertThat(SelectorMatcher.matches("a[href]", link)).isTrue();
        assertThat(SelectorMatcher.matches("*", link)).isTrue();
        assertThat(SelectorMatcher.matches("div a", link)).isFalse();
    }

    @Test
    void fontMetricsAreRead() {
        Document document = parse("<html><body><p style=\"font-size: 18.66px; font-weight: bold\">x</p></body></html>");
        StyleResolver resolver = new StyleResolver("");
        var style = resolver.resolve(document.selectFirst("p"));
        assertThat(StyleResolver.fontSizePx(style, 16)).isEqualTo(18.66);
        assertThat(StyleResolver.fontWeight(style)).isEqualTo(700);
        assertThat(StyleResolver.fontSizePx(java.util.Map.of("font-size", "1.5rem"), 16)).isEqualTo(24.0);
        assertThat(StyleResolver.fontSizePx(java.util.Map.of(), 16)).isEqualTo(16.0);
    }
}
