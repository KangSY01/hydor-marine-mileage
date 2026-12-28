package kr.hydor.mileage.service;

import kr.hydor.mileage.domain.*;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;
import java.util.Set;

// 모의 데이터. 서버를 처음 켰을 때(표가 비어 있을 때)와 "모의 데이터 초기화" 때 넣는다.
// 화면의 모의 서버(mockServer.js seed)와 같은 내용이다. 실제 개인정보는 없다.
@Service
public class SeedService implements ApplicationRunner {
    private static final long DAY = 86400000L, HOUR = 3600000L, MIN = 60000L;
    private final UsersRepo users; private final ActivitiesRepo activities; private final ScansRepo scans;
    private final LedgerRepo ledger; private final PhotosRepo photos; private final ApplicationsRepo applications;
    private final LogsRepo logs; private final SettingsRepo settings;

    public SeedService(UsersRepo users, ActivitiesRepo activities, ScansRepo scans, LedgerRepo ledger, PhotosRepo photos,
                       ApplicationsRepo applications, LogsRepo logs, SettingsRepo settings) {
        this.users = users; this.activities = activities; this.scans = scans; this.ledger = ledger; this.photos = photos;
        this.applications = applications; this.logs = logs; this.settings = settings;
    }

    @Override @Transactional
    public void run(ApplicationArguments args) { if (users.count() == 0) seed(); }

    @Transactional
    public void reset() {
        logs.deleteAllInBatch(); applications.deleteAllInBatch(); photos.deleteAllInBatch(); ledger.deleteAllInBatch();
        scans.deleteAllInBatch(); activities.deleteAllInBatch(); users.deleteAll(); settings.deleteAllInBatch();
        seed();
    }

    static long dayAt(int offset, int h, int m) {
        return LocalDate.now(MileageService.ZONE).plusDays(offset).atTime(h, m).atZone(MileageService.ZONE).toInstant().toEpochMilli();
    }

    private AppUser user(String id, String name, String type, String region, String device, String mode) {
        AppUser u = new AppUser();
        u.id = id; u.name = name; u.type = type; u.region = region; u.secret = Ids.secret(); u.mode = mode; u.font = 1;
        u.devices.addAll(Set.of(device));
        return u;
    }

    private Activity act(String id, String title, String cat, String mode, int pts, String region, String place, long s, long e) {
        Activity a = new Activity();
        a.id = id; a.title = title; a.category = cat; a.mode = mode; a.points = pts; a.region = region; a.place = place;
        a.startAt = s; a.endAt = e; a.perDay = 1;
        return a;
    }

    private void seed() {
        settings.save(new Settings());
        // 주민 C와 레저 D는 같은 기기를 쓴 것으로 둔다 (이상 적립 시연)
        users.saveAll(List.of(
                user("u_fisher", "어업인 A (가상)", "어업인", "부산 영도구", "dev-A1", "simple"),
                user("u_student", "학생 B (가상)", "학생", "부산 사하구", "dev-B2", "general"),
                user("u_resident", "지역주민 C (가상)", "지역주민", "부산 수영구", "dev-C3", "simple"),
                user("u_leisure", "레저 이용자 D (가상)", "해양레저 이용자", "부산 해운대구", "dev-C3", "general")));

        long t0 = dayAt(0, 0, 0), t1 = dayAt(0, 23, 59);
        Activity edu = act("a_edu", "해양안전 집합교육 (모의)", "교육", "startEnd", 1000, "부산 영도구", "영도 ○○교육장 (모의)", t0, t1);
        edu.apply = true; edu.capacity = 40; edu.description = "구명조끼 착용법, 해상 사고 시 행동 요령 (모의 교육 과정)";
        Activity exp = act("a_exp", "구명뗏목·VR 체험 (모의)", "체험", "startEnd", 1000, "부산 해운대구", "해운대 ○○체험관 (모의)", t0, t1);
        exp.apply = true; exp.capacity = 20; exp.description = "구명뗏목 탑승과 VR 해상 사고 체험 (모의)";
        Activity camp = act("a_camp", "해수욕장 안전 캠페인 (모의)", "캠페인", "single", 500, "부산 수영구", "○○해수욕장 (모의)", t0, t1);
        camp.limitNote = "행사당 1인 1회"; camp.description = "물놀이 안전 수칙 캠페인 참여 (모의)";
        Activity check = act("a_check", "출항 전 안전확인 사진 (모의)", "사고예방", "photo", 100, "전체", "선착장", t0, t1);
        check.limitNote = "1일 1회"; check.note = "구명조끼 착용 적립 대상 여부 확인 필요";
        check.description = "출항 전에 구명조끼를 입고 지시된 손동작과 함께 사진을 찍습니다";
        Activity swim = act("a_swim", "생존수영 실습 (모의)", "체험", "startEnd", 1000, "부산 사하구", "다대포 ○○수영장 (모의)", dayAt(2, 10, 0), dayAt(2, 12, 0));
        swim.limitNote = "수중 실습 1일 1회"; swim.apply = true; swim.capacity = 15;
        swim.description = "물에 빠졌을 때 오래 떠 있는 법 실습 (모의). 아직 운영시간이 아니라 스캔하면 거부됩니다";
        Activity edu2 = act("a_edu2", "수상레저 안전교육 (모의)", "교육", "startEnd", 1000, "부산 수영구", "수영만 ○○센터 (모의)", dayAt(5, 14, 0), dayAt(5, 17, 0));
        edu2.apply = true; edu2.capacity = 30; edu2.description = "수상레저 기구 안전 수칙 (모의)";
        Activity legal = act("a_legal", "어선원 법정 안전교육 (모의)", "교육", "startEnd", 0, "부산 영도구", "영도 ○○교육장 (모의)", t0, t1);
        legal.legalDuty = true; legal.apply = true; legal.capacity = 40;
        legal.description = "법정 의무교육 예시. 출석은 기록하지만 마일리지는 적립하지 않습니다";
        activities.saveAll(List.of(edu, exp, camp, check, swim, edu2, legal));

        long now = System.currentTimeMillis();
        ledger.saveAll(List.of(
                entry("u_fisher", "해양안전 온라인교육 (모의 지난 기록)", "적립", 500, now - 20 * DAY),
                entry("u_fisher", "출항 전 안전확인 (모의 지난 기록)", "적립", 100, now - 3 * DAY),
                entry("u_fisher", "사용 예시 (모의, 사용처 확인 필요)", "사용", 300, now - 2 * DAY),
                entry("u_student", "해양안전 온라인교육 (모의 지난 기록)", "적립", 500, now - 9 * DAY)));

        // 이상 적립 시연용 지난 스캔: 학생 B가 25분 사이에 멀리 떨어진 두 곳에서 인증됨
        scans.saveAll(List.of(
                scan("u_student", "past_1", "연안 정화 캠페인 (모의 지난 기록)", "기장 ○○항 (모의)", now - 26 * HOUR, "dev-B2"),
                scan("u_student", "past_2", "물놀이 안전 캠페인 (모의 지난 기록)", "다대포 ○○해변 (모의)", now - 26 * HOUR + 25 * MIN, "dev-B2"),
                scan("u_resident", "past_3", "해수욕장 안전 캠페인 (모의 지난 기록)", "○○해수욕장 (모의)", now - 50 * HOUR, "dev-C3"),
                scan("u_leisure", "past_3", "해수욕장 안전 캠페인 (모의 지난 기록)", "○○해수욕장 (모의)", now - 50 * HOUR + 3 * MIN, "dev-C3")));

        applications.saveAll(List.of(app("u_fisher", "a_edu", now - 4 * DAY), app("u_student", "a_swim", now - DAY)));
    }

    private LedgerEntry entry(String userId, String title, String type, int pts, long at) {
        LedgerEntry e = new LedgerEntry();
        e.id = Ids.next("l"); e.userId = userId; e.activityTitle = title; e.type = type; e.points = pts; e.at = at;
        return e;
    }
    private Scan scan(String userId, String actId, String title, String place, long at, String device) {
        Scan s = new Scan();
        s.id = Ids.next("s"); s.userId = userId; s.activityId = actId; s.activityTitle = title; s.kind = "single";
        s.place = place; s.at = at; s.staff = "현장 담당자"; s.device = device; s.via = "QR";
        return s;
    }
    private Application app(String userId, String actId, long at) {
        Application a = new Application();
        a.id = Ids.next("ap"); a.userId = userId; a.activityId = actId; a.at = at;
        return a;
    }
}
