package com.moamen.uxaudit.rules;

import com.moamen.uxaudit.core.AuditContext;
import com.moamen.uxaudit.core.Finding;
import java.util.List;

/** One check. Detection only: the wording of the finding and its fix live in the web catalog. */
public interface Rule {

    String id();

    String category();

    String severity();

    String wcag();

    List<Finding> evaluate(AuditContext context);

    default Finding.Builder finding() {
        return Finding.builder(id(), category(), severity(), wcag());
    }
}
