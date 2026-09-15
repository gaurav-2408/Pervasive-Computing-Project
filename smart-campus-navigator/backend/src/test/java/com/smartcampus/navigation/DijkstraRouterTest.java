package com.smartcampus.navigation;

import java.util.*;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.*;
import com.smartcampus.navigation.algorithm.DijkstraRouter;
import com.smartcampus.navigation.dto.*;
import com.smartcampus.navigation.entity.CongestionLevel;
import com.smartcampus.navigation.exception.ApiException;

class DijkstraRouterTest {
    private final DijkstraRouter router = new DijkstraRouter();
    private EdgeResponse edge(long id, long a, long b, double distance, double minutes, boolean blocked, CongestionLevel congestion) {
        return new EdgeResponse(id, a, b, distance, minutes, blocked, congestion);
    }
    @Test void shortestAndFastestCanDiffer() {
        var edges = List.of(edge(1,1,3,200,5,false,CongestionLevel.LOW), edge(2,1,2,175,1,false,CongestionLevel.LOW), edge(3,2,3,175,1,false,CongestionLevel.LOW));
        assertThat(router.route(1,3,edges,RoutingMode.SHORTEST,false).locationIds()).containsExactly(1L,3L);
        assertThat(router.route(1,3,edges,RoutingMode.FASTEST,false).locationIds()).containsExactly(1L,2L,3L);
    }
    @Test void urgencyChangesContextPreference() {
        var edges = List.of(edge(1,1,3,200,5,false,CongestionLevel.LOW), edge(2,1,2,175,1,false,CongestionLevel.LOW), edge(3,2,3,175,1,false,CongestionLevel.LOW));
        assertThat(router.route(1,3,edges,RoutingMode.CONTEXT_AWARE,false).locationIds()).containsExactly(1L,3L);
        assertThat(router.route(1,3,edges,RoutingMode.CONTEXT_AWARE,true).locationIds()).containsExactly(1L,2L,3L);
    }
    @Test void everyModeExcludesBlockedEdges() {
        var edges = List.of(edge(1,1,3,1,0.1,true,CongestionLevel.LOW), edge(2,1,2,100,2,false,CongestionLevel.LOW), edge(3,2,3,100,2,false,CongestionLevel.LOW));
        for (var mode : RoutingMode.values()) assertThat(router.route(1,3,edges,mode,false).locationIds()).containsExactly(1L,2L,3L);
    }
    @Test void congestionCanMakeALongerRouteBetter() {
        var edges = List.of(edge(1,1,3,200,3,false,CongestionLevel.HIGH), edge(2,1,2,150,2,false,CongestionLevel.LOW), edge(3,2,3,150,2,false,CongestionLevel.LOW));
        assertThat(router.route(1,3,edges,RoutingMode.SHORTEST,false).locationIds()).containsExactly(1L,3L);
        assertThat(router.route(1,3,edges,RoutingMode.CONTEXT_AWARE,false).locationIds()).containsExactly(1L,2L,3L);
    }
    @Test void pathsAreBidirectionalAndSameLocationIsZeroCost() {
        var edges = List.of(edge(1,1,2,100,2,false,CongestionLevel.LOW));
        assertThat(router.route(2,1,edges,RoutingMode.SHORTEST,false).locationIds()).containsExactly(2L,1L);
        var same = router.route(1,1,List.of(),RoutingMode.CONTEXT_AWARE,false);
        assertThat(same.locationIds()).containsExactly(1L);
        assertThat(same.score()).isZero(); assertThat(same.edges()).isEmpty();
    }
    @Test void disconnectedGraphHasNoRoute() {
        assertThatThrownBy(() -> router.route(1,2,List.of(),RoutingMode.FASTEST,false)).isInstanceOf(ApiException.class).hasMessageContaining("No walkable route");
    }
    @Test void queueRevisitsNodesWhenABetterPathIsFound() {
        var edges = List.of(edge(1,1,2,100,1,false,CongestionLevel.LOW), edge(2,1,3,20,1,false,CongestionLevel.LOW), edge(3,3,2,20,1,false,CongestionLevel.LOW), edge(4,2,4,10,1,false,CongestionLevel.LOW));
        assertThat(router.route(1,4,edges,RoutingMode.SHORTEST,false).locationIds()).containsExactly(1L,3L,2L,4L);
    }
}
