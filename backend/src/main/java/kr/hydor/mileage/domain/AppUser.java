package kr.hydor.mileage.domain;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import java.util.LinkedHashSet;
import java.util.Set;

// 참여자 (F1). 모두 가상 사용자이며 실제 개인정보는 받지 않는다.
@Entity
@Table(name = "app_user")
public class AppUser {
    @Id public String id;
    public String name;
    public String type;      // 지역주민·학생·어업인·해양레저 이용자
    public String region;
    public String mode;      // simple(간편) / general(일반)
    public int font = 1;     // 글자 크기 1~3
    public String proxyBy;   // 담당자가 대리 등록했으면 담당자 이름

    // 개인 QR을 만드는 비밀 키. 본인 폰에만 한 번 내려주고, 다른 화면에는 절대 보내지 않는다.
    @JsonIgnore public String secret;

    // 로그인한 기기 (이상 적립: 한 기기 여러 계정 탐지)
    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "user_device", joinColumns = @JoinColumn(name = "user_id"))
    @Column(name = "device")
    public Set<String> devices = new LinkedHashSet<>();
}
