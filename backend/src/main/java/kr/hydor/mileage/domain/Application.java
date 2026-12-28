package kr.hydor.mileage.domain;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.*;

// 활동·교육 참여 신청 (선택 기능 O1·O2)
@Entity
@Table(name = "application")
public class Application {
    @Id public String id;
    public String userId;
    public String activityId;
    @JsonProperty("at") @Column(name = "at_ms") public long at;
}
