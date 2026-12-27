package com.moamen.uxaudit.api;

import com.moamen.uxaudit.core.AuditService;
import com.moamen.uxaudit.core.Finding;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class AuditController {

    private final AuditService auditService;

    public AuditController(AuditService auditService) {
        this.auditService = auditService;
    }

    public record AuditRequest(
            String url,
            @NotBlank(message = "html is required") @Size(max = 4_000_000, message = "html is too large") String html,
            String viewport) {
    }

    public record FindingDto(
            String ruleId,
            String category,
            String severity,
            String wcag,
            String selector,
            String snippet,
            int elementCount,
            Map<String, Object> measured,
            String message) {

        static FindingDto from(Finding finding) {
            return new FindingDto(
                    finding.ruleId(),
                    finding.category(),
                    finding.severity(),
                    finding.wcag(),
                    finding.selector(),
                    finding.snippet(),
                    finding.elementCount(),
                    finding.measured(),
                    finding.message());
        }
    }

    public record MetaDto(
            int elementsScanned,
            int rulesRun,
            int durationMs,
            String engineVersion,
            boolean truncated) {
    }

    public record AuditResponse(List<FindingDto> findings, MetaDto meta) {
    }

    @PostMapping("/v1/audit")
    public ResponseEntity<AuditResponse> audit(@Valid @RequestBody AuditRequest request) {
        String viewport = request.viewport() == null ? "desktop" : request.viewport();
        if (!viewport.equals("desktop") && !viewport.equals("mobile")) {
            return ResponseEntity.badRequest().build();
        }
        AuditService.AuditResult result = auditService.audit(request.url(), request.html(), viewport);
        List<FindingDto> findings = result.findings().stream().map(FindingDto::from).toList();
        AuditService.Meta meta = result.meta();
        return ResponseEntity.status(HttpStatus.OK)
                .body(new AuditResponse(findings, new MetaDto(
                        meta.elementsScanned(),
                        meta.rulesRun(),
                        meta.durationMs(),
                        meta.engineVersion(),
                        meta.truncated())));
    }

    @GetMapping("/v1/rules")
    public Map<String, Object> rules() {
        return Map.of(
                "count", auditService.rules().size(),
                "rules", auditService.rules().stream()
                        .map(rule -> Map.of(
                                "id", rule.id(),
                                "category", rule.category(),
                                "severity", rule.severity(),
                                "wcag", rule.wcag() == null ? "" : rule.wcag()))
                        .toList());
    }
}
