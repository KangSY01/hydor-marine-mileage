package kr.hydor.mileage.domain;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.*;

// 인증 기록 (QR 스캔·대리·일괄). 사용자별 인증기록(F5-6)의 바탕.
@Entity
public class Scan {
    @Id public String id;
    public String userId;
    public String activityId;
    public String activityTitle;
    public String kind;    // start / end / single
    @JsonProperty("at") @Column(name = "at_ms") public long at;
    public String staff;
    public String place;
    public String device;
    public String via;     // QR / 대리 / 일괄
}
