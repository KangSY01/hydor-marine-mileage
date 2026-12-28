package kr.hydor.mileage.domain;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.*;

// 활동 (F5-1). 점수는 안내 자료의 부산형 검토안(확정 기준 아님).
@Entity
public class Activity {
    @Id public String id;
    public String title;
    public String category;   // 교육·체험·캠페인·사고예방·자격
    public String mode;       // startEnd(시작·종료 QR) / single(QR 1회) / photo(사진)
    public int points;
    public String region;
    public String place;
    @JsonProperty("start") @Column(name = "start_at") public long startAt;
    @JsonProperty("end") @Column(name = "end_at") public long endAt;
    public int perDay = 1;
    public String limitNote;
    public String note;
    @JsonProperty("desc") @Column(name = "description", length = 1000) public String description;
    public boolean apply;      // 참여 신청 받기 (O1·O2)
    public Integer capacity;
    public boolean legalDuty;  // 법정 의무 → 적립 제외
}
