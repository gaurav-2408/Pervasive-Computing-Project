package com.smartcampus.navigation.controller;

import com.smartcampus.navigation.dto.EdgeContextRequest;
import com.smartcampus.navigation.dto.WalkwayResponse;
import com.smartcampus.navigation.service.WalkingNetwork;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController @RequestMapping("/api/walkways")
public class WalkwayController {
    private static final String CONTRIBUTOR = WalkwayController.class.getName() + ".contributor";
    private final WalkingNetwork network;
    public WalkwayController(WalkingNetwork network){this.network=network;}
    @GetMapping public ResponseEntity<List<WalkwayResponse>> list() {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(network.walkways());
    }
    @GetMapping("/metadata") public Map<String,Object> metadata(){return network.metadata();}
    @PutMapping("/{id}/context") public WalkwayResponse update(@PathVariable long id,@Valid @RequestBody EdgeContextRequest request){return network.update(id,request);}

    public record PaceObservation(@NotNull @DecimalMin("0.15") @DecimalMax("3.0") Double metersPerSecond,
                                  @NotNull @Positive Long observedAt) {}

    @PostMapping("/{id}/observations")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void observe(@PathVariable long id, @Valid @RequestBody PaceObservation reading, HttpSession session) {
        UUID contributor;
        synchronized (session) {
            contributor = (UUID) session.getAttribute(CONTRIBUTOR);
            if (contributor == null) {
                contributor = UUID.randomUUID();
                session.setAttribute(CONTRIBUTOR, contributor);
            }
        }
        network.observe(contributor, id, reading.observedAt(), reading.metersPerSecond());
    }
}
