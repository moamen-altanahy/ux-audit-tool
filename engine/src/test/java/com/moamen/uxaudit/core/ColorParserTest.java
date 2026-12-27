package com.moamen.uxaudit.core;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

class ColorParserTest {

    @Test
    @DisplayName("parses short and long hex forms")
    void parsesHex() {
        assertThat(ColorParser.parse("#fff")).hasValueSatisfying(color -> {
            assertThat(color.r()).isEqualTo(255);
            assertThat(color.g()).isEqualTo(255);
            assertThat(color.b()).isEqualTo(255);
            assertThat(color.a()).isEqualTo(1.0);
        });
        assertThat(ColorParser.parse("#f26b21")).hasValueSatisfying(color -> {
            assertThat(color.r()).isEqualTo(242);
            assertThat(color.g()).isEqualTo(107);
            assertThat(color.b()).isEqualTo(33);
        });
        assertThat(ColorParser.parse("#4a7c3f80")).hasValueSatisfying(
                color -> assertThat(color.a()).isCloseTo(0.5, org.assertj.core.data.Offset.offset(0.01)));
    }

    @Test
    void parsesFunctionalNotation() {
        assertThat(ColorParser.parse("rgb(11, 93, 87)")).hasValueSatisfying(color -> {
            assertThat(color.r()).isEqualTo(11);
            assertThat(color.g()).isEqualTo(93);
            assertThat(color.b()).isEqualTo(87);
        });
        assertThat(ColorParser.parse("rgba(0, 0, 0, 0.4)")).hasValueSatisfying(
                color -> assertThat(color.a()).isCloseTo(0.4, org.assertj.core.data.Offset.offset(0.001)));
        assertThat(ColorParser.parse("rgb(255 255 255 / 50%)")).hasValueSatisfying(color -> {
            assertThat(color.r()).isEqualTo(255);
            assertThat(color.a()).isCloseTo(0.5, org.assertj.core.data.Offset.offset(0.001));
        });
    }

    @Test
    void parsesNamedColours() {
        assertThat(ColorParser.parse("white")).hasValueSatisfying(color -> assertThat(color.hex()).isEqualTo("#ffffff"));
        assertThat(ColorParser.parse("black")).hasValueSatisfying(color -> assertThat(color.hex()).isEqualTo("#000000"));
        assertThat(ColorParser.parse("transparent")).hasValueSatisfying(color -> assertThat(color.isTransparent()).isTrue());
    }

    @Test
    void refusesWhatItCannotResolve() {
        assertThat(ColorParser.parse(null)).isEmpty();
        assertThat(ColorParser.parse("")).isEmpty();
        assertThat(ColorParser.parse("linear-gradient(#fff, #000)")).isEmpty();
        assertThat(ColorParser.parse("url(bg.png)")).isEmpty();
        assertThat(ColorParser.parse("currentColor")).isEmpty();
        assertThat(ColorParser.parse("var(--brand)")).isEmpty();
        assertThat(ColorParser.parse("#12")).isEmpty();
    }

    @Test
    void compositesOverBackdrop() {
        Rgba translucent = new Rgba(0, 0, 0, 0.5);
        Rgba white = new Rgba(255, 255, 255, 1.0);
        Rgba mixed = translucent.over(white);
        assertThat(mixed.r()).isEqualTo(128);
        assertThat(mixed.g()).isEqualTo(128);
        assertThat(mixed.a()).isEqualTo(1.0);
    }
}
