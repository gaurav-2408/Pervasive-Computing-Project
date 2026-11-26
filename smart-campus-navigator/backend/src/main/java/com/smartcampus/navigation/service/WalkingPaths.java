package com.smartcampus.navigation.service;

import java.util.*;
import com.smartcampus.navigation.service.WalkingNetwork.Way;

/** Directed, weighted walking graph for one pair of snapped endpoints. */
final class WalkingPaths {
    record Arc(long from, long to, String segment, double meters, double minutes, double score, Way way) {}
    private record Visit(long node, double cost) {}
    private record Tree(Map<Long, Double> costs, Map<Long, Arc> links) {}
    private final Map<Long, List<Arc>> outgoing = new HashMap<>();
    private final Map<Long, List<Arc>> incoming = new HashMap<>();

    void add(Arc arc) {
        outgoing.computeIfAbsent(arc.from(), key -> new ArrayList<>()).add(arc);
        incoming.computeIfAbsent(arc.to(), key -> new ArrayList<>()).add(arc);
    }

    private Tree search(long start, Long stop, boolean backwards, boolean outdoors) {
        var adjacency = backwards ? incoming : outgoing;
        Map<Long, Double> costs = new HashMap<>();
        Map<Long, Arc> links = new HashMap<>();
        var queue = new PriorityQueue<>(Comparator.comparingDouble(Visit::cost).thenComparingLong(Visit::node));
        costs.put(start, 0.0);
        queue.add(new Visit(start, 0));
        while (!queue.isEmpty()) {
            Visit current = queue.remove();
            if (current.cost() > costs.get(current.node())) continue;
            if (stop != null && stop == current.node()) break;
            for (Arc arc : adjacency.getOrDefault(current.node(), List.of())) {
                if (outdoors && arc.way().indoors()) continue;
                long next = backwards ? arc.from() : arc.to();
                double cost = current.cost() + arc.score();
                if (cost >= costs.getOrDefault(next, Double.POSITIVE_INFINITY)) continue;
                costs.put(next, cost);
                links.put(next, arc);
                queue.add(new Visit(next, cost));
            }
        }
        return new Tree(costs, links);
    }

    // Join two shortest-path trees at a real junction. Reject walks that double back.
    private static List<Arc> through(long via, Tree from, Tree to) {
        var path = new LinkedList<Arc>();
        Set<Long> seen = new HashSet<>();
        seen.add(via);
        for (Arc arc = from.links().get(via); arc != null; arc = from.links().get(arc.from())) {
            seen.add(arc.from());
            path.addFirst(arc);
        }
        if (to != null) {
            for (Arc arc = to.links().get(via); arc != null; arc = to.links().get(arc.to())) {
                if (!seen.add(arc.to())) return null;
                path.addLast(arc);
            }
        }
        return List.copyOf(path);
    }

    List<List<Arc>> candidates(long start, long end, boolean alternatives) {
        if (start == end) return List.of(List.of());
        Tree from = search(start, alternatives ? null : end, false, false);
        if (!from.costs().containsKey(end)) return List.of();
        List<Arc> primary = through(end, from, null);
        if (!alternatives) return List.of(primary);
        Set<List<Arc>> paths = new LinkedHashSet<>();
        paths.add(primary);
        if (primary.stream().anyMatch(arc -> arc.way().indoors())) {
            Tree outdoor = search(start, end, false, true);
            if (outdoor.costs().containsKey(end)) paths.add(through(end, outdoor, null));
        }
        Tree to = search(end, null, true, false);
        for (long via : new TreeSet<>(from.links().keySet())) {
            Arc before = from.links().get(via), after = to.links().get(via);
            if (after == null || before.from() == after.to()) continue;
            List<Arc> path = through(via, from, to);
            if (path != null) paths.add(path);
        }
        return List.copyOf(paths);
    }
}
