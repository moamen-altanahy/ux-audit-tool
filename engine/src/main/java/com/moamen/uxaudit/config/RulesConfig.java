package com.moamen.uxaudit.config;

import com.moamen.uxaudit.rules.ContrastRule;
import com.moamen.uxaudit.rules.FormErrorRule;
import com.moamen.uxaudit.rules.FormLabelRule;
import com.moamen.uxaudit.rules.HeadingOrderRule;
import com.moamen.uxaudit.rules.ImageAltRule;
import com.moamen.uxaudit.rules.KeyboardTrapRule;
import com.moamen.uxaudit.rules.LandmarksRule;
import com.moamen.uxaudit.rules.LangRule;
import com.moamen.uxaudit.rules.LinkPurposeRule;
import com.moamen.uxaudit.rules.Rule;
import com.moamen.uxaudit.rules.TapTargetRule;
import com.moamen.uxaudit.rules.ViewportZoomRule;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** The rule set, in one place, so the catalog and the engine cannot drift silently. */
@Configuration
public class RulesConfig {

    @Bean
    public Rule contrastRule() {
        return new ContrastRule();
    }

    @Bean
    public Rule imageAltRule() {
        return new ImageAltRule();
    }

    @Bean
    public Rule formLabelRule() {
        return new FormLabelRule();
    }

    @Bean
    public Rule headingOrderRule() {
        return new HeadingOrderRule();
    }

    @Bean
    public Rule tapTargetRule() {
        return new TapTargetRule();
    }

    @Bean
    public Rule formErrorRule() {
        return new FormErrorRule();
    }

    @Bean
    public Rule keyboardTrapRule() {
        return new KeyboardTrapRule();
    }

    @Bean
    public Rule viewportZoomRule() {
        return new ViewportZoomRule();
    }

    @Bean
    public Rule linkPurposeRule() {
        return new LinkPurposeRule();
    }

    @Bean
    public Rule langRule() {
        return new LangRule();
    }

    @Bean
    public Rule landmarksRule() {
        return new LandmarksRule();
    }

}
