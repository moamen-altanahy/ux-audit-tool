package com.moamen.uxaudit.core;

import java.util.LinkedHashMap;
import java.util.Map;

/** One finding, with the evidence a reader needs to check it themselves. */
public final class Finding {

    private final String ruleId;
    private final String category;
    private final String severity;
    private final String wcag;
    private final String selector;
    private final String snippet;
    private final int elementCount;
    private final Map<String, Object> measured;
    private final String message;

    private Finding(Builder builder) {
        this.ruleId = builder.ruleId;
        this.category = builder.category;
        this.severity = builder.severity;
        this.wcag = builder.wcag;
        this.selector = builder.selector;
        this.snippet = builder.snippet;
        this.elementCount = Math.max(1, builder.elementCount);
        this.measured = builder.measured;
        this.message = builder.message;
    }

    public String ruleId() {
        return ruleId;
    }

    public String category() {
        return category;
    }

    public String severity() {
        return severity;
    }

    public String wcag() {
        return wcag;
    }

    public String selector() {
        return selector;
    }

    public String snippet() {
        return snippet;
    }

    public int elementCount() {
        return elementCount;
    }

    public Map<String, Object> measured() {
        return measured;
    }

    public String message() {
        return message;
    }

    public static Builder builder(String ruleId, String category, String severity, String wcag) {
        return new Builder(ruleId, category, severity, wcag);
    }

    public static final class Builder {
        private final String ruleId;
        private final String category;
        private final String severity;
        private final String wcag;
        private String selector;
        private String snippet;
        private int elementCount = 1;
        private final Map<String, Object> measured = new LinkedHashMap<>();
        private String message;

        private Builder(String ruleId, String category, String severity, String wcag) {
            this.ruleId = ruleId;
            this.category = category;
            this.severity = severity;
            this.wcag = wcag;
        }

        public Builder selector(String value) {
            this.selector = value;
            return this;
        }

        public Builder snippet(String value) {
            this.snippet = value;
            return this;
        }

        public Builder elementCount(int value) {
            this.elementCount = value;
            return this;
        }

        public Builder measured(String key, Object value) {
            if (value != null) {
                this.measured.put(key, value);
            }
            return this;
        }

        public Builder message(String value) {
            this.message = value;
            return this;
        }

        public Finding build() {
            return new Finding(this);
        }
    }
}
