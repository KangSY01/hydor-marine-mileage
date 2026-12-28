package kr.hydor.mileage.domain;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface LedgerRepo extends JpaRepository<LedgerEntry, String> {
    List<LedgerEntry> findByUserId(String userId);
    boolean existsByRefId(String refId);
}
