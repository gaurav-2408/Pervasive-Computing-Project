package com.smartcampus.navigation.algorithm;
import java.util.*;
import org.springframework.stereotype.Component;
import org.springframework.http.HttpStatus;
import com.smartcampus.navigation.dto.*;
import com.smartcampus.navigation.exception.ApiException;

@Component
public class DijkstraRouter {
    public record Path(List<Long> locationIds, List<EdgeResponse> edges, double score) {}
    private record Step(long node, double score) {}
    private record Link(long node, EdgeResponse edge) {}

    public double edgeScore(EdgeResponse edge, RoutingMode mode, boolean urgent) {
        double time = adjustedMinutes(edge);
        return switch (mode) {
            case SHORTEST -> edge.distanceMeters();
            case FASTEST -> time;
            // Fixed units make scores additive and comparable across differently sized graphs.
            case CONTEXT_AWARE -> (urgent ? 0.2 : 0.55) * edge.distanceMeters() / 100.0
                + (urgent ? 0.8 : 0.45) * time / 2.0
                + edge.congestionLevel().penalty() * edge.estimatedWalkingTimeMinutes() / 2.0;
        };
    }
    public double adjustedMinutes(EdgeResponse edge) {
        return edge.estimatedWalkingTimeMinutes() * edge.congestionLevel().timeMultiplier();
    }
    public Path route(long source, long destination, List<EdgeResponse> edges, RoutingMode mode, boolean urgent) {
        Map<Long, List<Link>> graph = new HashMap<>();
        for (EdgeResponse edge : edges) {
            if (edge.blocked()) continue;
            graph.computeIfAbsent(edge.sourceLocationId(), k -> new ArrayList<>()).add(new Link(edge.destinationLocationId(), edge));
            graph.computeIfAbsent(edge.destinationLocationId(), k -> new ArrayList<>()).add(new Link(edge.sourceLocationId(), edge));
        }
        Map<Long, Double> best = new HashMap<>();
        Map<Long, Long> previous = new HashMap<>();
        Map<Long, EdgeResponse> selected = new HashMap<>();
        PriorityQueue<Step> queue = new PriorityQueue<>(Comparator.comparingDouble(Step::score).thenComparingLong(Step::node));
        best.put(source, 0.0); queue.add(new Step(source, 0));
        while (!queue.isEmpty()) {
            Step current = queue.poll();
            if (current.score() > best.getOrDefault(current.node(), Double.POSITIVE_INFINITY)) continue;
            if (current.node() == destination) break;
            for (Link link : graph.getOrDefault(current.node(), List.of())) {
                double score = current.score() + edgeScore(link.edge(), mode, urgent);
                if (score < best.getOrDefault(link.node(), Double.POSITIVE_INFINITY)) {
                    best.put(link.node(), score); previous.put(link.node(), current.node());
                    selected.put(link.node(), link.edge()); queue.add(new Step(link.node(), score));
                }
            }
        }
        if (!best.containsKey(destination))
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "No walkable route is available. Check the blocked paths in Context simulator.");
        LinkedList<Long> nodes = new LinkedList<>();
        LinkedList<EdgeResponse> pathEdges = new LinkedList<>();
        long cursor = destination; nodes.addFirst(cursor);
        while (cursor != source) {
            pathEdges.addFirst(selected.get(cursor)); cursor = previous.get(cursor); nodes.addFirst(cursor);
        }
        return new Path(List.copyOf(nodes), List.copyOf(pathEdges), best.get(destination));
    }
}

