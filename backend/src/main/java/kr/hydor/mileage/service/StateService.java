package kr.hydor.mileage.service;

import kr.hydor.mileage.domain.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;

// 화면이 한 번에 받아 가는 전체 상태. 화면은 2초마다 "바뀐 게 있나" 물어보고(version), 바뀌었을 때만 다시 받는다.
// 이렇게 하면 휴대폰(참여자·담당자)과 PC(관리자)가 같은 데이터를 본다.
// 비밀 키와 사진 원본은 여기 넣지 않는다 (비밀 키는 본인 폰에만, 사진은 관리자가 열 때만 따로).
@Service
public class StateService {
    private final AtomicLong version = new AtomicLong(1);
    private final UsersRepo users; private final ActivitiesRepo activities; private final ScansRepo scans;
    private final LedgerRepo ledger; private final PhotosRepo photos; private final ApplicationsRepo applications;
    private final LogsRepo logs; private final MileageService mileage;

    public StateService(UsersRepo users, ActivitiesRepo activities, ScansRepo scans, LedgerRepo ledger, PhotosRepo photos,
                        ApplicationsRepo applications, LogsRepo logs, MileageService mileage) {
        this.users = users; this.activities = activities; this.scans = scans; this.ledger = ledger; this.photos = photos;
        this.applications = applications; this.logs = logs; this.mileage = mileage;
    }

    public long version() { return version.get(); }
    public void changed() { version.incrementAndGet(); }

    @Transactional(readOnly = true)
    public Map<String, Object> state() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("version", version.get());
        m.put("users", users.findAll());
        m.put("activities", activities.findAll());
        m.put("scans", scans.findAll());
        m.put("ledger", ledger.findAll());
        m.put("photos", photos.findAll().stream().sorted(Comparator.comparingLong(p -> p.submittedAt)).toList());
        m.put("log", logs.findTop200ByOrderBySeqDesc());
        m.put("applications", applications.findAll());
        m.put("settings", mileage.settings());
        m.put("anomalies", mileage.anomalies());
        return m;
    }
}
