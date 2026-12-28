package kr.hydor.mileage.domain;

import org.springframework.data.jpa.repository.JpaRepository;

public interface UsersRepo extends JpaRepository<AppUser, String> {
}
