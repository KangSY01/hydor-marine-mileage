package kr.hydor.mileage.service;

import kr.hydor.mileage.domain.AppUser;
import java.util.Map;

// 인증·적립 결과. 화면은 status 값으로 색과 제목을 정한다.
// credited, start, excluded, duplicate, limit, daylimit, cap, expired, outside, tooshort, invalid
public record Result(boolean ok, String status, String message, Integer points, Boolean partial, Map<String, String> user) {
    static Result of(boolean ok, String status, String message, AppUser u) {
        return new Result(ok, status, message, null, null, brief(u));
    }
    static Map<String, String> brief(AppUser u) {
        return u == null ? null : Map.of("id", u.id, "name", u.name, "type", u.type);
    }
    Result withUser(AppUser u) { return new Result(ok, status, message, points, partial, brief(u)); }
}
