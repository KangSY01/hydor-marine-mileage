package kr.hydor.mileage.domain;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.*;

// 인증 시도 기록 (실패 포함). 담당자 화면의 최근 스캔과 이상 적립 분류에 쓴다.
@Entity
@Table(name = "scan_log")
public class ScanLog {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) @com.fasterxml.jackson.annotation.JsonIgnore public Long seq;
    @JsonProperty("at") @Column(name = "at_ms") public long at;
    public String activityId;
    public String staff;
    public String status;
    public String userId;
    public String userName;
    public String message;
    public String via;
    public Boolean delayed;   // 오프라인에서 저장했다가 나중에 보낸 건
}
