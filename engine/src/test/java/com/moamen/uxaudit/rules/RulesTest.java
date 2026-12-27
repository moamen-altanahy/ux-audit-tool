package com.moamen.uxaudit.rules;

import static org.assertj.core.api.Assertions.assertThat;

import com.moamen.uxaudit.core.AuditContext;
import com.moamen.uxaudit.core.Finding;
import java.util.List;
import org.jsoup.Jsoup;
import org.junit.jupiter.api.Test;

class RulesTest {

    private static AuditContext context(String body) {
        return new AuditContext(Jsoup.parse("<html lang=\"en\"><head><meta name=\"viewport\" content=\"width=device-width\">"
                + "<style>body{color:#101828;background:#ffffff}</style></head><body>" + body + "</body></html>"), "desktop");
    }

    private static AuditContext bare(String html) {
        return new AuditContext(Jsoup.parse(html), "desktop");
    }

    @Test
    void contrastFlagsLowRatioAndStaysQuietOnGoodPairs() {
        AuditContext bad = context("<div style=\"background:#f26b21\"><p style=\"color:#ffffff\">Read the news</p></div>");
        List<Finding> findings = new ContrastRule().evaluate(bad);
        assertThat(findings).isNotEmpty();
        assertThat(findings.get(0).measured()).containsEntry("background", "#f26b21");
        assertThat(findings.get(0).measured().get("ratio")).isEqualTo(3.04);

        AuditContext good = context("<p style=\"color:#101828;background:#ffffff\">Read the news</p>");
        assertThat(new ContrastRule().evaluate(good)).isEmpty();
    }

    @Test
    void contrastSkipsGradientBackgrounds() {
        AuditContext context = context(
                "<div style=\"background-image:linear-gradient(#000,#111)\"><p style=\"color:#ffffff\">Text here</p></div>");
        assertThat(new ContrastRule().evaluate(context)).isEmpty();
    }

    @Test
    void imageAltReportsMissingEmptyAndFilename() {
        AuditContext context = context("""
                <img src="a.jpg">
                <img src="b.jpg" alt="">
                <img src="c.jpg" alt="DSC_0421.JPG">
                <img src="d.jpg" alt="Volunteers harvesting carrots">
                <img src="e.jpg" alt="" role="presentation">
                """);
        List<Finding> findings = new ImageAltRule().evaluate(context);
        assertThat(findings).hasSize(3);
        assertThat(findings).allSatisfy(finding -> assertThat(finding.elementCount()).isEqualTo(1));
    }

    @Test
    void formLabelAcceptsEveryRealLabellingRoute() {
        AuditContext context = context("""
                <form>
                  <label for="a">Name</label><input id="a">
                  <label>Email <input id="b"></label>
                  <input id="c" aria-label="Phone">
                  <input id="d" placeholder="No label here">
                </form>
                """);
        List<Finding> findings = new FormLabelRule().evaluate(context);
        assertThat(findings).hasSize(1);
        assertThat(findings.get(0).elementCount()).isEqualTo(1);
        assertThat(findings.get(0).measured()).containsEntry("placeholderOnly", 1);
    }

    @Test
    void headingOrderFindsMissingH1AndSkips() {
        List<Finding> findings = new HeadingOrderRule().evaluate(context("<h2>One</h2><h4>Two</h4>"));
        assertThat(findings).extracting(Finding::ruleId).containsOnly("heading-order");
        assertThat(findings).anySatisfy(finding -> assertThat(finding.measured()).containsEntry("h1", 0));
        assertThat(findings).anySatisfy(finding -> assertThat(finding.measured()).containsEntry("skips", 1));

        assertThat(new HeadingOrderRule().evaluate(context("<h1>One</h1><h2>Two</h2><h3>Three</h3>"))).isEmpty();
    }

    @Test
    void tapTargetIgnoresInlineLinksInsideSentences() {
        AuditContext context = context("<p>Read the <a href=\"/x\">2026 report</a> for the numbers.</p>");
        assertThat(new TapTargetRule().evaluate(context)).isEmpty();
    }

    @Test
    void tapTargetFlagsDeclaredSmallBox() {
        AuditContext context = context("<a href=\"/x\" style=\"display:inline-block;width:16px;height:16px\">x</a>");
        List<Finding> findings = new TapTargetRule().evaluate(context);
        assertThat(findings).hasSize(1);
        assertThat(findings.get(0).measured()).containsEntry("minimum", 24.0);
    }

    @Test
    void formErrorLooksForAnnouncementWiring() {
        assertThat(new FormErrorRule().evaluate(context("<form><input id=\"a\"><button>Send</button></form>"))).hasSize(1);
        assertThat(new FormErrorRule().evaluate(context(
                "<form><input id=\"a\" aria-describedby=\"err\"><p id=\"err\" role=\"alert\">Enter a name</p></form>"))).isEmpty();
    }

    @Test
    void keyboardTrapFindsPositiveTabindexAndHiddenFocusables() {
        List<Finding> findings = new KeyboardTrapRule().evaluate(
                context("<a href=\"/a\" tabindex=\"2\">a</a><div aria-hidden=\"true\"><a href=\"/b\">b</a></div>"));
        assertThat(findings).extracting(Finding::ruleId).containsOnly("keyboard-trap");
        assertThat(findings).hasSizeGreaterThanOrEqualTo(2);
    }

    @Test
    void viewportZoomFlagsBlockedPinchZoom() {
        List<Finding> blocked = new ViewportZoomRule().evaluate(
                bare("<html><head><meta name=\"viewport\" content=\"width=device-width,user-scalable=no\"></head><body></body></html>"));
        assertThat(blocked).hasSize(1);
        assertThat(blocked.get(0).measured()).containsEntry("userScalableDisabled", true);

        List<Finding> capped = new ViewportZoomRule().evaluate(
                bare("<html><head><meta name=\"viewport\" content=\"width=device-width,maximum-scale=1\"></head><body></body></html>"));
        assertThat(capped).hasSize(1);

        assertThat(new ViewportZoomRule().evaluate(
                bare("<html><head><meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"></head><body></body></html>")))
                .isEmpty();
    }

    @Test
    void linkPurposeCountsRepeatedGenericText() {
        List<Finding> findings = new LinkPurposeRule().evaluate(
                context("<a href=\"/1\">read more</a><a href=\"/2\">read more</a><a href=\"/3\">Give monthly</a>"));
        assertThat(findings).hasSize(1);
        assertThat(findings.get(0).measured()).containsEntry("occurrences", 2);
    }

    @Test
    void langAndLandmarks() {
        assertThat(new LangRule().evaluate(bare("<html><body></body></html>"))).hasSize(1);
        assertThat(new LangRule().evaluate(bare("<html lang=\"ar\"><body></body></html>"))).isEmpty();
        assertThat(new LandmarksRule().evaluate(bare("<html><body><nav><a href=\"/\">x</a></nav></body></html>"))).hasSize(1);
        assertThat(new LandmarksRule().evaluate(
                bare("<html><body><a href=\"#main\">Skip to content</a><main id=\"main\"></main></body></html>"))).isEmpty();
    }
}
