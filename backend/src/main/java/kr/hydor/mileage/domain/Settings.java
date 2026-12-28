package kr.hydor.mileage.domain;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;

// 적립 기준 (F5-8). 아직 팀이 정하지 않은 값은 모두 여기서 바꿀 수 있게 둔다.
@Entity
@Table(name = "app_settings")
public class Settings {
    @Id @JsonIgnore public int id = 1;
    public int annualCap = 12000;        // OT 강의 값. 기준 기간(1~12월인지)은 확인 필요
    public int dailyProgramLimit = 3;    // 하루 참여 프로그램 수 (결정 필요, 예시 3). 0이면 끔
    public int nearMinutes = 60;         // 이상 적립: N분 안에 다른 장소 (결정 필요)
    public int photoLimitSec = 30;       // 사진 촬영 제한 시간 (결정 필요, 예시 30초)
    public int minMinutes = 0;           // 교육·체험 최소 참여 시간 (결정 필요). 0이면 검사 안 함
    public boolean useLocation = false;  // 위치 정보 사용 (결정 필요). 지금은 활동 장소로만 판단
}
