package kr.hydor.mileage.domain;

import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.*;

// 마일리지 이력 (F4): 적립·사용·취소
@Entity
@Table(name = "ledger_entry")
public class LedgerEntry {
    @Id public String id;
    public String userId;
    public String activityId;
    public String activityTitle;
    public String type;    // 적립 / 사용 / 취소
    public int points;
    @JsonProperty("at") @Column(name = "at_ms") public long at;
    public String memo;
    public String refId;   // 취소가 가리키는 원래 적립
}
