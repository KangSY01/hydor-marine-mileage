package kr.hydor.mileage.service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;

// 개인 QR 검증 (확정). 폰(frontend/src/lib/personalQr.js)과 똑같은 계산을 서버에서 한다.
// QR 내용: HM1|사용자ID|시간구간|8자리코드. 시간 구간은 60초, 구간이 바뀐 뒤 30초까지는 직전 코드도 받는다 → 유효 60~90초.
public final class PersonalQr {
    public static final int STEP_SEC = 60;
    public static final int GRACE_SEC = 30;
    private PersonalQr() {}

    public record Parsed(String userId, long win, String code) {}

    public static Parsed parse(String text) {
        if (text == null) return null;
        String[] p = text.trim().split("\\|");
        if (p.length != 4 || !"HM1".equals(p[0])) return null;
        try { return new Parsed(p[1], Long.parseLong(p[2]), p[3]); } catch (NumberFormatException e) { return null; }
    }

    public static long windowOf(long ms) { return Math.floorDiv(ms, STEP_SEC * 1000L); }

    public static String codeFor(String secret, String userId, long win) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] s = mac.doFinal((userId + ":" + win).getBytes(StandardCharsets.UTF_8));
            int n = ((s[0] & 0x7f) << 24) | ((s[1] & 0xff) << 16) | ((s[2] & 0xff) << 8) | (s[3] & 0xff);
            return String.format("%08d", n % 100000000);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    // 시간 조건: 찍은 시각(ms) 기준으로 지금 구간이거나, 직전 구간이면서 바뀐 지 30초 이내
    public static boolean isFresh(long win, long ms) {
        long now = windowOf(ms);
        if (win == now) return true;
        double secInto = (ms / 1000.0) % STEP_SEC;
        return win == now - 1 && secInto < GRACE_SEC;
    }
}
