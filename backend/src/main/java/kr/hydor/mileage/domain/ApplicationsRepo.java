package kr.hydor.mileage.domain;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface ApplicationsRepo extends JpaRepository<Application, String> {
    List<Application> findByUserIdAndActivityId(String userId, String activityId);
}
