package kr.hydor.mileage;

import kr.hydor.mileage.domain.*;
import kr.hydor.mileage.service.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

// 적립 규칙 테스트. 메모리 DB(H2)로 돌아서 PostgreSQL 설치 없이 `mvn test`로 확인할 수 있다.
@SpringBootTest
class MileageServiceTest {
    @Autowired MileageService svc;
    @Autowired SeedService seed;
    @Autowired UsersRepo users;
    @Autowired ActivitiesRepo activities;

    @BeforeEach void reset() { seed.reset(); }

    String qr(String userId, long ms) {
        AppUser u = users.findById(userId).orElseThrow();
        long win = PersonalQr.windowOf(ms);
        return "HM1|" + u.id + "|" + win + "|" + PersonalQr.codeFor(u.secret, u.id, win);
    }
    String status(String userId, String act) { return svc.verifyScan(qr(userId, System.currentTimeMillis()), act, "t", null).status(); }

    @Test void 폰과_서버의_QR_계산이_같다() {
        // 같은 값을 frontend/src/lib/personalQr.js 로 계산하면 05068980
        assertEquals("05068980", PersonalQr.codeFor("0123456789abcdef0123456789abcdef", "u_fisher", 29973881));
    }

    @Test void 시작_종료_두번_스캔해야_적립되고_세번째는_중복() {
        assertEquals("start", status("u_fisher", "a_edu"));
        assertEquals("credited", status("u_fisher", "a_edu"));
        assertEquals("duplicate", status("u_fisher", "a_edu"));
        assertEquals(1600, svc.earnedThisYear("u_fisher"));
    }

    @Test void 캠페인은_1인_1회() {
        assertEquals("credited", status("u_fisher", "a_camp"));
        assertEquals("duplicate", status("u_fisher", "a_camp"));
    }

    @Test void 만료된_QR과_위조된_QR은_거부() {
        long old = System.currentTimeMillis() - 125_000;
        assertEquals("expired", svc.verifyScan(qr("u_fisher", old), "a_camp", "t", null).status());
        String forged = qr("u_fisher", System.currentTimeMillis());
        forged = forged.substring(0, forged.length() - 1) + (forged.endsWith("0") ? "1" : "0");
        assertEquals("invalid", svc.verifyScan(forged, "a_camp", "t", null).status());
    }

    @Test void 오프라인으로_늦게_보내도_찍은_시각_기준으로_판단() {
        long takenAt = System.currentTimeMillis() - 40_000; // 40초 전에 찍고 지금 보냄
        assertEquals("credited", svc.verifyScan(qr("u_fisher", takenAt), "a_camp", "t", takenAt).status());
    }

    @Test void 운영시간_밖은_거부() { assertEquals("outside", status("u_fisher", "a_swim")); }

    @Test void 법정_의무교육은_출석만_기록하고_적립_제외() {
        status("u_fisher", "a_legal");
        assertEquals("excluded", status("u_fisher", "a_legal"));
        assertEquals(600, svc.earnedThisYear("u_fisher"));
    }

    @Test void 하루_참여_프로그램_수_제한() {
        status("u_fisher", "a_edu"); status("u_fisher", "a_legal"); status("u_fisher", "a_camp");
        assertEquals("daylimit", status("u_fisher", "a_exp"));
    }

    @Test void 연간_한도를_넘는_부분은_적립하지_않음() {
        svc.updateSettings(Map.of("annualCap", 1000));
        Result r = svc.verifyScan(qr("u_fisher", System.currentTimeMillis()), "a_camp", "t", null);
        assertEquals(400, r.points()); // 이미 600점 → 400점만
        assertTrue(r.partial());
    }

    @Test void 최소_참여_시간을_켜면_바로_종료_스캔은_거부() {
        svc.updateSettings(Map.of("minMinutes", 30));
        status("u_fisher", "a_edu");
        assertEquals("tooshort", status("u_fisher", "a_edu"));
    }

    @Test void 대리_인증과_일괄_인증() {
        AppUser u = svc.proxyRegister("바다할머니", "어업인", null, "담당자");
        assertEquals("credited", svc.proxyCheckIn(u.id, "a_camp", "담당자").status());
        List<Result> out = svc.batchCheckIn(List.of("u_resident", "u_leisure"), "a_exp");
        assertTrue(out.stream().allMatch(r -> "credited".equals(r.status())));
    }

    @Test void 사진은_검토_대기였다가_승인되면_적립() {
        Photo p = new Photo();
        p.userId = "u_fisher"; p.activityId = "a_check"; p.gesture = "손가락 2개"; p.hash = "1010101010101010101010101010101010101010101010101010101010101010";
        p.shownAt = System.currentTimeMillis() - 5000; p.takenAt = System.currentTimeMillis(); p.limitSec = 30;
        Photo saved = svc.submitPhoto(p);
        assertEquals("검토 대기", saved.status);
        assertEquals("credited", svc.reviewPhoto(saved.id, true, null).status());
        // 같은 사진(해시)을 다시 내면 재사용 의심
        Photo again = new Photo();
        again.userId = "u_fisher"; again.activityId = "a_check"; again.hash = p.hash; again.shownAt = p.shownAt; again.takenAt = p.takenAt; again.limitSec = 30;
        assertTrue(svc.submitPhoto(again).ai.contains("의심"));
    }

    @Autowired LedgerRepo ledger;
    @Test void 적립_취소는_한_번만_되고_한도에서_빠진다() {
        status("u_fisher", "a_camp");
        String id = ledger.findByUserId("u_fisher").stream().filter(l -> "a_camp".equals(l.activityId)).findFirst().orElseThrow().id;
        assertTrue(svc.cancelEntry(id));
        assertFalse(svc.cancelEntry(id));
        assertEquals(600, svc.earnedThisYear("u_fisher"));
    }

    @Test void 이상_적립_자동_분류() {
        var kinds = svc.anomalies().stream().map(m -> (String) m.get("kind")).toList();
        assertTrue(kinds.contains("한 기기 여러 계정"));
        assertTrue(kinds.contains("짧은 시간에 여러 장소"));
    }
}
