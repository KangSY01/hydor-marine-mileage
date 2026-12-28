package kr.hydor.mileage.domain;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.annotation.JsonRawValue;
import jakarta.persistence.*;

// 사진 인증 (F2-P). 제출 즉시 끝나고, 관리자가 AI 판정을 참고해 승인·반려한다.
@Entity
public class Photo {
    @Id public String id;
    public String userId;
    public String activityId;
    public String gesture;
    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY) @Column(columnDefinition = "text") public String image; // 데이터 URL. 받기만 하고 목록에는 넣지 않는다 (따로 내려줌)
    public String hash;      // 8x8 평균 해시 (재사용 의심 계산용)
    public long shownAt;
    public long takenAt;
    public long submittedAt;
    public int limitSec;
    public String status;    // AI 판정 중 / 검토 대기 / 승인 / 반려
    public String reason;
    @JsonRawValue @Column(columnDefinition = "text") public String ai; // AI 판정 결과 (JSON)

    public String getImageUrl() { return "/api/photos/" + id + "/image"; }
}
