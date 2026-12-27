package com.moamen.uxaudit.api;

import com.moamen.uxaudit.core.AuditService;
import java.lang.management.ManagementFactory;
import java.util.Map;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class HealthController {

    private final AuditService auditService;
    private final long startedAt = System.currentTimeMillis();

    public HealthController(AuditService auditService) {
        this.auditService = auditService;
    }

    @GetMapping({"/healthz", "/health"})
    public ResponseEntity<Map<String, Object>> health() {
        return ResponseEntity.ok(Map.of(
                "status", "UP",
                "version", auditService.version(),
                "rules", auditService.rules().size(),
                "runs", auditService.runCount(),
                "uptimeMs", System.currentTimeMillis() - startedAt,
                "jvm", System.getProperty("java.version"),
                "heapUsedMb", (Runtime.getRuntime().totalMemory() - Runtime.getRuntime().freeMemory()) / (1024 * 1024),
                "processors", Runtime.getRuntime().availableProcessors(),
                "startedAt", ManagementFactory.getRuntimeMXBean().getStartTime()));
    }
}
