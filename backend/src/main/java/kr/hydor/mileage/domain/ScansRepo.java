package kr.hydor.mileage.domain;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface ScansRepo extends JpaRepository<Scan, String> {
    List<Scan> findByUserIdAndActivityId(String userId, String activityId);
    List<Scan> findByUserId(String userId);
}
