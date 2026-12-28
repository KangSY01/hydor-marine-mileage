package kr.hydor.mileage.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import kr.hydor.mileage.domain.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.*;
import java.util.*;
import java.util.stream.Collectors;

// 적립 규칙의 본체. frontend/src/lib/mockServer.js 의 규칙과 같다.
// 규칙을 바꾸면 두 곳을 함께 바꿀 것 (모의 서버는 서버 없이 링크로 시연할 때 쓴다).
@Service
@Transactional
public class MileageService {
    public static final ZoneId ZONE = ZoneId.of("Asia/Seoul");

    private final UsersRepo users;
    private final ActivitiesRepo activities;
    private final ScansRepo scans;
    private final LedgerRepo ledger;
    private final PhotosRepo photos;
    private final ApplicationsRepo applications;
    private final LogsRepo logs;
    private final SettingsRepo settingsRepo;
    private final ObjectMapper json;

    public MileageService(UsersRepo users, ActivitiesRepo activities, ScansRepo scans, LedgerRepo ledger, PhotosRepo photos,
                          ApplicationsRepo applications, LogsRepo logs, SettingsRepo settingsRepo, ObjectMapper json) {
        this.users = users; this.activities = activities; this.scans = scans; this.ledger = ledger; this.photos = photos;
        this.applications = applications; this.logs = logs; this.settingsRepo = settingsRepo; this.json = json;
    }

    // ---------- 공통 ----------
    public Settings settings() { return settingsRepo.findById(1).orElseGet(() -> settingsRepo.save(new Settings())); }

    static long startOfDay(long ms) { return Instant.ofEpochMilli(ms).atZone(ZONE).toLocalDate().atStartOfDay(ZONE).toInstant().toEpochMilli(); }
    static long startOfYear(long ms) { return LocalDate.of(Instant.ofEpochMilli(ms).atZone(ZONE).getYear(), 1, 1).atStartOfDay(ZONE).toInstant().toEpochMilli(); }

    // 연간 한도 계산: 올해 적립 - 올해 취소 (사용은 넣지 않음)
    @Transactional(readOnly = true)
    public int earnedThisYear(String userId) {
        long y = startOfYear(System.currentTimeMillis());
        return ledger.findByUserId(userId).stream().filter(l -> l.at >= y)
                .mapToInt(l -> "적립".equals(l.type) ? l.points : "취소".equals(l.type) ? -l.points : 0).sum();
    }

    private Result credit(AppUser user, Activity a, String memo) {
        long today = startOfDay(System.currentTimeMillis());
        long countToday = ledger.findByUserId(user.id).stream()
                .filter(l -> a.id.equals(l.activityId) && "적립".equals(l.type) && l.at >= today).count();
        if (a.perDay > 0 && countToday >= a.perDay)
            return Result.of(false, "limit", "오늘 이 활동은 이미 " + a.perDay + "회 적립됐습니다", user);
        int cap = settings().annualCap;
        int remain = cap - earnedThisYear(user.id);
        if (remain <= 0) return Result.of(false, "cap", String.format("연간 적립 한도(%,d점)에 도달했습니다", cap), user);
        int pts = Math.min(a.points, remain);
        LedgerEntry e = new LedgerEntry();
        e.id = Ids.next("l"); e.userId = user.id; e.activityId = a.id; e.activityTitle = a.title;
        e.type = "적립"; e.points = pts; e.at = System.currentTimeMillis(); e.memo = memo;
        ledger.save(e);
        boolean partial = pts < a.points;
        return new Result(true, "credited", String.format("%,d점 적립%s", pts, partial ? " (연간 한도까지만)" : ""), pts, partial, Result.brief(user));
    }

    // ---------- 인증 공통 규칙 (QR, 대리, 일괄이 같이 쓴다) ----------
    private Result checkIn(AppUser user, Activity a, long at, String staff, String via, String device) {
        if (at < a.startAt || at > a.endAt) return Result.of(false, "outside", "활동 운영시간이 아닙니다", user);
        if ("photo".equals(a.mode)) return Result.of(false, "invalid", "이 활동은 사진 인증 활동입니다", user);

        List<Scan> mine = scans.findByUserIdAndActivityId(user.id, a.id);
        String kind;
        if ("single".equals(a.mode)) {
            if (!mine.isEmpty()) return Result.of(false, "duplicate", "이미 인증했습니다 (1인 1회)", user);
            kind = "single";
        } else {
            Optional<Scan> start = mine.stream().filter(s -> "start".equals(s.kind)).findFirst();
            boolean hasEnd = mine.stream().anyMatch(s -> "end".equals(s.kind));
            if (start.isPresent() && hasEnd) return Result.of(false, "duplicate", "이미 시작·종료 인증을 마쳤습니다", user);
            kind = start.isPresent() ? "end" : "start";
            // 최소 참여 시간 (결정 필요, 0이면 검사 안 함)
            int min = settings().minMinutes;
            if (start.isPresent() && min > 0 && at - start.get().at < min * 60000L)
                return Result.of(false, "tooshort", "최소 참여 시간(" + min + "분)이 지나지 않았습니다", user);
        }
        // 하루 참여 프로그램 수 제한 (OT). 새 프로그램을 시작할 때만 센다.
        if (!"end".equals(kind)) {
            long day = startOfDay(at);
            long others = scans.findByUserId(user.id).stream()
                    .filter(s -> s.at >= day && !a.id.equals(s.activityId)).map(s -> s.activityId).distinct().count();
            int limit = settings().dailyProgramLimit;
            if (limit > 0 && others >= limit)
                return Result.of(false, "daylimit", "오늘 참여 가능한 프로그램 수(" + limit + "개)를 넘었습니다", user);
        }
        Scan s = new Scan();
        s.id = Ids.next("s"); s.userId = user.id; s.activityId = a.id; s.activityTitle = a.title; s.kind = kind; s.at = at;
        s.staff = staff; s.place = a.place; s.via = via;
        s.device = device != null ? device : user.devices.stream().findFirst().orElse("-");
        scans.save(s);
        if ("start".equals(kind)) return Result.of(true, "start", "시작 인증 완료. 끝날 때 한 번 더 스캔하세요", user);
        if (a.legalDuty) return Result.of(true, "excluded", "출석 기록 완료. 법정 의무교육이라 적립하지 않습니다", user);
        return credit(user, a, via + " 인증" + ("end".equals(kind) ? " (시작·종료)" : ""));
    }

    private void writeLog(String activityId, String staff, Result r, String via, Boolean delayed) {
        ScanLog l = new ScanLog();
        l.at = System.currentTimeMillis(); l.activityId = activityId; l.staff = staff; l.status = r.status();
        l.message = r.message(); l.via = via; l.delayed = delayed;
        if (r.user() != null) { l.userId = r.user().get("id"); l.userName = r.user().get("name"); }
        logs.save(l);
    }

    // ---------- 담당자 QR 스캔 (F2) ----------
    // scannedAt: 오프라인에서 저장했다가 나중에 보낸 경우 찍은 시각. 유효시간은 그 시각 기준으로 본다.
    public Result verifyScan(String qrText, String activityId, String staff, Long scannedAt) {
        long at = scannedAt != null ? scannedAt : System.currentTimeMillis();
        Result r = verify(qrText, activityId, staff, at);
        writeLog(activityId, staff, r, "QR", at < System.currentTimeMillis() - 5000 ? Boolean.TRUE : null);
        return r;
    }

    private Result verify(String qrText, String activityId, String staff, long at) {
        Activity a = activityId == null ? null : activities.findById(activityId).orElse(null);
        if (a == null) return Result.of(false, "invalid", "활동을 먼저 고르세요", null);
        PersonalQr.Parsed p = PersonalQr.parse(qrText);
        if (p == null) return Result.of(false, "invalid", "이 앱의 QR이 아닙니다", null);
        AppUser u = users.findById(p.userId()).orElse(null);
        if (u == null) return Result.of(false, "invalid", "등록되지 않은 사용자입니다", null);
        if (!PersonalQr.codeFor(u.secret, u.id, p.win()).equals(p.code())) return Result.of(false, "invalid", "위조된 QR입니다", u);
        if (!PersonalQr.isFresh(p.win(), at)) return Result.of(false, "expired", "만료된 QR입니다 (캡처·공유 의심)", u);
        return checkIn(u, a, at, staff, "QR", null);
    }

    // ---------- 대리 등록·인증 (F1-4) ----------
    public AppUser proxyRegister(String name, String type, String region, String staff) {
        AppUser u = newUser(name, type);
        u.region = region == null || region.isBlank() ? "-" : region;
        u.proxyBy = staff == null ? "현장 담당자" : staff;
        return users.save(u);
    }

    public Result proxyCheckIn(String userId, String activityId, String staff) {
        AppUser u = users.findById(userId).orElse(null);
        Activity a = activities.findById(activityId).orElse(null);
        if (u == null || a == null) return Result.of(false, "invalid", "사용자 또는 활동이 없습니다", null);
        Result r = checkIn(u, a, System.currentTimeMillis(), staff, "대리", "담당자 폰");
        writeLog(activityId, staff, r, "대리", null);
        return r;
    }

    // ---------- 일괄 인증 (F5-7) ----------
    public List<Result> batchCheckIn(List<String> userIds, String activityId) {
        Activity a = activities.findById(activityId).orElseThrow();
        List<Result> out = new ArrayList<>();
        for (String id : userIds) {
            AppUser u = users.findById(id).orElse(null);
            if (u == null) continue;
            Result r = checkIn(u, a, System.currentTimeMillis(), "관리자 일괄", "일괄", "관리자 PC");
            if (r.ok() && "start".equals(r.status())) r = checkIn(u, a, System.currentTimeMillis(), "관리자 일괄", "일괄", "관리자 PC");
            writeLog(activityId, "관리자 일괄", r, "일괄", null);
            out.add(r);
        }
        return out;
    }

    // ---------- 사진 인증 (F2-P) ----------
    public Photo submitPhoto(Photo in) {
        Photo p = new Photo();
        p.id = Ids.next("p"); p.userId = in.userId; p.activityId = in.activityId; p.gesture = in.gesture; p.image = in.image;
        p.hash = in.hash; p.shownAt = in.shownAt; p.takenAt = in.takenAt; p.limitSec = in.limitSec;
        p.submittedAt = System.currentTimeMillis(); p.status = "AI 판정 중";
        photos.save(p);
        attachMockAi(p); // 실제로는 뒤에서(비동기) AI API를 부른다. 참여자는 기다리지 않는다.
        return p;
    }

    static int hamming(String a, String b) {
        if (a == null || b == null || a.length() != b.length()) return 999;
        int n = 0; for (int i = 0; i < a.length(); i++) if (a.charAt(i) != b.charAt(i)) n++; return n;
    }

    // 모의 AI 판정: 사용할 AI API는 결정 필요. 재사용 의심만 실제로 계산한다.
    private void attachMockAi(Photo p) {
        int minDist = photos.findByUserId(p.userId).stream().filter(x -> !x.id.equals(p.id))
                .mapToInt(x -> hamming(x.hash, p.hash)).min().orElse(999);
        boolean reuse = minDist <= 6;
        boolean late = p.limitSec > 0 && (p.takenAt - p.shownAt) / 1000.0 > p.limitSec;
        Map<String, Object> ai = new LinkedHashMap<>();
        ai.put("mock", true);
        ai.put("items", List.of(
                Map.of("label", "구명조끼 착용", "value", "AI API 연결 전 (모의)"),
                Map.of("label", "지시 동작 일치", "value", "AI API 연결 전 (모의)"),
                Map.of("label", "장소 느낌 (바다/실내)", "value", "AI API 연결 전 (모의)"),
                Map.of("label", "AI 생성 의심", "value", "AI API 연결 전 (참고 표시만)"),
                Map.of("label", "지난 사진 재사용", "value", reuse ? "의심 (지난 사진과 거의 같음)" : "해당 없음")));
        ai.put("level", reuse ? "의심" : "참고 필요");
        ai.put("late", late);
        try { p.ai = json.writeValueAsString(ai); } catch (Exception e) { p.ai = null; }
        p.status = "검토 대기";
        photos.save(p);
    }

    public Result reviewPhoto(String photoId, boolean approve, String reason) {
        Photo p = photos.findById(photoId).orElse(null);
        if (p == null || !"검토 대기".equals(p.status)) return Result.of(false, "invalid", "검토할 수 없는 사진입니다", null);
        if (!approve) { p.status = "반려"; p.reason = reason == null || reason.isBlank() ? "관리자 반려" : reason; return Result.of(true, "rejected", p.reason, null); }
        AppUser u = users.findById(p.userId).orElseThrow();
        Activity a = activities.findById(p.activityId).orElseThrow();
        Result r = credit(u, a, "사진 인증 (관리자 승인)");
        p.status = r.ok() ? "승인" : "반려";
        p.reason = r.ok() ? "" : r.message();
        return r;
    }

    // ---------- 관리자: 활동, 취소·환수, 설정 ----------
    public Activity addActivity(Activity a) {
        a.id = Ids.next("a");
        if (a.legalDuty) a.points = 0;
        if (a.perDay <= 0) a.perDay = 1;
        return activities.save(a);
    }

    public boolean cancelEntry(String entryId) {
        LedgerEntry e = ledger.findById(entryId).orElse(null);
        if (e == null || !"적립".equals(e.type) || ledger.existsByRefId(entryId)) return false;
        LedgerEntry c = new LedgerEntry();
        c.id = Ids.next("l"); c.userId = e.userId; c.activityId = e.activityId; c.activityTitle = e.activityTitle;
        c.type = "취소"; c.points = e.points; c.at = System.currentTimeMillis(); c.memo = "관리자 취소·환수"; c.refId = entryId;
        ledger.save(c);
        return true;
    }

    public Settings updateSettings(Map<String, Object> patch) {
        Settings s = settings();
        if (patch.get("annualCap") instanceof Number n) s.annualCap = Math.max(0, n.intValue());
        if (patch.get("dailyProgramLimit") instanceof Number n) s.dailyProgramLimit = Math.max(0, n.intValue());
        if (patch.get("nearMinutes") instanceof Number n) s.nearMinutes = Math.max(0, n.intValue());
        if (patch.get("photoLimitSec") instanceof Number n) s.photoLimitSec = Math.max(0, n.intValue());
        if (patch.get("minMinutes") instanceof Number n) s.minMinutes = Math.max(0, n.intValue());
        if (patch.get("useLocation") instanceof Boolean b) s.useLocation = b;
        return settingsRepo.save(s);
    }

    // ---------- 가입·내 정보 (F1) ----------
    private AppUser newUser(String name, String type) {
        AppUser u = new AppUser();
        u.id = Ids.next("u");
        u.name = (name == null || name.isBlank() ? "이름 없음" : name.trim()) + " (가상)";
        u.type = type; u.region = "-"; u.secret = Ids.secret(); u.mode = "simple"; u.font = 1;
        return u;
    }
    public AppUser addUser(String name, String type) { return users.save(newUser(name, type)); }

    public void noteDevice(String userId, String device) {
        users.findById(userId).ifPresent(u -> { if (device != null && !device.isBlank()) u.devices.add(device); });
    }

    public AppUser updateUser(String userId, Map<String, Object> patch) {
        AppUser u = users.findById(userId).orElseThrow();
        if (patch.get("name") instanceof String s) u.name = s;
        if (patch.get("type") instanceof String s) u.type = s;
        if (patch.get("mode") instanceof String s && (s.equals("simple") || s.equals("general"))) u.mode = s;
        if (patch.get("font") instanceof Number n) u.font = Math.min(3, Math.max(1, n.intValue()));
        return u;
    }

    // ---------- 신청 (O1·O2) ----------
    public void toggleApply(String userId, String activityId) {
        List<Application> mine = applications.findByUserIdAndActivityId(userId, activityId);
        if (!mine.isEmpty()) { applications.deleteAll(mine); return; }
        Application a = new Application();
        a.id = Ids.next("ap"); a.userId = userId; a.activityId = activityId; a.at = System.currentTimeMillis();
        applications.save(a);
    }

    // ---------- 이상 적립 자동 분류 (F5-4) ----------
    @Transactional(readOnly = true)
    public List<Map<String, Object>> anomalies() {
        List<Map<String, Object>> out = new ArrayList<>();
        List<AppUser> all = users.findAll();
        Map<String, List<AppUser>> byDevice = new LinkedHashMap<>();
        all.forEach(u -> u.devices.forEach(d -> byDevice.computeIfAbsent(d, k -> new ArrayList<>()).add(u)));
        byDevice.forEach((dev, us) -> {
            if (us.size() > 1) out.add(item("한 기기 여러 계정", us.stream().map(u -> u.name).collect(Collectors.joining(", ")),
                    us.stream().map(u -> u.id).toList(), "기기 " + dev + "에서 " + us.size() + "개 계정이 로그인", null));
        });
        long near = settings().nearMinutes * 60000L;
        for (AppUser u : all) {
            List<Scan> sc = scans.findByUserId(u.id).stream().sorted(Comparator.comparingLong(s -> s.at)).toList();
            for (int i = 1; i < sc.size(); i++) {
                Scan a = sc.get(i - 1), b = sc.get(i);
                if (a.place != null && b.place != null && !a.place.equals(b.place) && b.at - a.at < near)
                    out.add(item("짧은 시간에 여러 장소", u.name, List.of(u.id), Math.round((b.at - a.at) / 60000.0) + "분 사이에 " + a.place + " → " + b.place, b.at));
            }
        }
        for (ScanLog l : logs.findTop200ByOrderBySeqDesc()) {
            if ("daylimit".equals(l.status)) out.add(item("하루 참여 제한 초과 시도", l.userName, l.userId == null ? List.of() : List.of(l.userId), l.message, l.at));
            if ("expired".equals(l.status)) out.add(item("만료된 QR 사용 시도", l.userName, l.userId == null ? List.of() : List.of(l.userId), "캡처·공유 의심", l.at));
        }
        return out;
    }

    private static Map<String, Object> item(String kind, String who, List<String> ids, String detail, Long at) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("kind", kind); m.put("who", who); m.put("userIds", ids); m.put("detail", detail);
        if (at != null) m.put("at", at);
        return m;
    }
}
