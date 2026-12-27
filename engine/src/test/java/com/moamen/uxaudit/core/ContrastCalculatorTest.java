package com.moamen.uxaudit.core;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class ContrastCalculatorTest {

    @Test
    void blackOnWhiteIsTwentyOne() {
        double ratio = ContrastCalculator.ratio(new Rgba(0, 0, 0, 1), new Rgba(255, 255, 255, 1));
        assertThat(ratio).isCloseTo(21.0, org.assertj.core.data.Offset.offset(0.01));
    }

    @Test
    void sameColourIsOne() {
        double ratio = ContrastCalculator.ratio(new Rgba(120, 120, 120, 1), new Rgba(120, 120, 120, 1));
        assertThat(ratio).isCloseTo(1.0, org.assertj.core.data.Offset.offset(0.001));
    }

    @Test
    void measuresTheCommunityHarvestOrange() {
        // White text on the orange menu bar: the manual review measured 3.93:1.
        double ratio = ContrastCalculator.roundedRatio(new Rgba(255, 255, 255, 1), new Rgba(226, 114, 38, 1));
        assertThat(ratio).isBetween(3.0, 4.5);
        assertThat(ratio).isLessThan(ContrastCalculator.AA_NORMAL);
    }

    @Test
    void roundsToTwoDecimals() {
        double ratio = ContrastCalculator.roundedRatio(new Rgba(255, 255, 255, 1), new Rgba(242, 107, 33, 1));
        assertThat(ratio).isEqualTo(3.04);
    }

    @Test
    void largeTextThresholds() {
        assertThat(ContrastCalculator.isLargeText(24, 400)).isTrue();
        assertThat(ContrastCalculator.isLargeText(18.66, 700)).isTrue();
        assertThat(ContrastCalculator.isLargeText(18.66, 400)).isFalse();
        assertThat(ContrastCalculator.isLargeText(16, 700)).isFalse();
        assertThat(ContrastCalculator.requiredRatio(16, 400)).isEqualTo(4.5);
        assertThat(ContrastCalculator.requiredRatio(28, 400)).isEqualTo(3.0);
    }
}
