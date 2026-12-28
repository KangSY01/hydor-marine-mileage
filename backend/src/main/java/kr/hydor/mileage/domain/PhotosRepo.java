package kr.hydor.mileage.domain;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface PhotosRepo extends JpaRepository<Photo, String> {
    List<Photo> findByUserId(String userId);
}
