package kr.hydor.mileage.web;

import kr.hydor.mileage.domain.*;
import kr.hydor.mileage.service.*;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;

import java.util.*;

// 화면(frontend)이 부르는 API. 바뀌는 요청 뒤에는 state.changed()로 버전을 올려 다른 기기가 새로 받게 한다.
@RestController
@RequestMapping("/api")
public class ApiController {
    private final MileageService svc;
    private final StateService state;
    private final SeedService seed;
    private final UsersRepo users;
    private final PhotosRepo photos;

    public ApiController(MileageService svc, StateService state, SeedService seed, UsersRepo users, PhotosRepo photos) {
        this.svc = svc; this.state = state; this.seed = seed; this.users = users; this.photos = photos;
    }

    private <T> T changed(T v) { state.changed(); return v; }

    // ---- 전체 상태 (2초마다 확인, 바뀌었을 때만 내려줌) ----
    @GetMapping("/state")
    public ResponseEntity<?> getState(@RequestParam(required = false) Long since) {
        if (since != null && since == state.version()) return ResponseEntity.status(HttpStatus.NOT_MODIFIED).build();
        return ResponseEntity.ok(state.state());
    }

    // ---- 가입·로그인 (F1) ----
    public record NewUser(String name, String type) {}
    @PostMapping("/users")
    public Map<String, Object> addUser(@RequestBody NewUser b) {
        AppUser u = changed(svc.addUser(b.name(), b.type()));
        return Map.of("id", u.id, "secret", u.secret); // 비밀 키는 가입한 본인 폰에만 한 번 내려준다
    }

    // 시연용: 가상 사용자로 바로 로그인할 때 그 폰에 비밀 키를 내려준다.
    // 실제 서비스에서는 문자 인증 등 본인 확인 뒤에만 내려줘야 한다 (가입 항목·인증 방식 결정 필요).
    @PostMapping("/users/{id}/login")
    public ResponseEntity<?> login(@PathVariable String id, @RequestBody(required = false) Map<String, String> b) {
        return users.findById(id).map(u -> {
            if (b != null) svc.noteDevice(id, b.get("device"));
            state.changed();
            return ResponseEntity.ok((Object) Map.of("id", u.id, "secret", u.secret));
        }).orElse(ResponseEntity.notFound().build());
    }

    @PatchMapping("/users/{id}")
    public AppUser updateUser(@PathVariable String id, @RequestBody Map<String, Object> patch) { return changed(svc.updateUser(id, patch)); }

    // ---- 담당자 QR 스캔 (F2) ----
    public record ScanReq(String text, String activityId, String staff, Long scannedAt) {}
    @PostMapping("/scan")
    public Result scan(@RequestBody ScanReq b) { return changed(svc.verifyScan(b.text(), b.activityId(), b.staff() == null ? "현장 담당자" : b.staff(), b.scannedAt())); }

    // ---- 대리 등록·인증 (F1-4) ----
    public record ProxyUser(String name, String type, String region, String staff) {}
    @PostMapping("/proxy/users")
    public AppUser proxyRegister(@RequestBody ProxyUser b) { return changed(svc.proxyRegister(b.name(), b.type(), b.region(), b.staff())); }

    public record ProxyCheck(String userId, String activityId, String staff) {}
    @PostMapping("/proxy/checkin")
    public Result proxyCheckIn(@RequestBody ProxyCheck b) { return changed(svc.proxyCheckIn(b.userId(), b.activityId(), b.staff() == null ? "현장 담당자" : b.staff())); }

    // ---- 일괄 인증 (F5-7) ----
    public record Batch(List<String> userIds, String activityId) {}
    @PostMapping("/batch")
    public List<Result> batch(@RequestBody Batch b) { return changed(svc.batchCheckIn(b.userIds(), b.activityId())); }

    // ---- 사진 인증 (F2-P) ----
    @PostMapping("/photos")
    public Photo submitPhoto(@RequestBody Photo p) { return changed(svc.submitPhoto(p)); }

    @GetMapping("/photos/{id}/image")
    public ResponseEntity<byte[]> image(@PathVariable String id) {
        return photos.findById(id).filter(p -> p.image != null && p.image.startsWith("data:")).map(p -> {
            String[] parts = p.image.split(",", 2);
            String mime = parts[0].substring(5).replace(";base64", "");
            return ResponseEntity.ok().contentType(MediaType.parseMediaType(mime)).body(Base64.getDecoder().decode(parts[1]));
        }).orElse(ResponseEntity.notFound().build());
    }

    public record Review(boolean approve, String reason) {}
    @PostMapping("/photos/{id}/review")
    public Result review(@PathVariable String id, @RequestBody Review b) { return changed(svc.reviewPhoto(id, b.approve(), b.reason())); }

    // ---- 관리자 ----
    @PostMapping("/activities")
    public Activity addActivity(@RequestBody Activity a) { return changed(svc.addActivity(a)); }

    @PostMapping("/ledger/{id}/cancel")
    public Map<String, Boolean> cancel(@PathVariable String id) { return changed(Map.of("ok", svc.cancelEntry(id))); }

    @PutMapping("/settings")
    public Settings settings(@RequestBody Map<String, Object> patch) { return changed(svc.updateSettings(patch)); }

    public record Apply(String userId, String activityId) {}
    @PostMapping("/applications/toggle")
    public Map<String, Boolean> toggle(@RequestBody Apply b) { svc.toggleApply(b.userId(), b.activityId()); return changed(Map.of("ok", true)); }

    @PostMapping("/reset")
    public Map<String, Boolean> reset() { seed.reset(); return changed(Map.of("ok", true)); }

    @GetMapping("/health")
    public Map<String, Object> health() { return Map.of("ok", true, "version", state.version()); }
}
