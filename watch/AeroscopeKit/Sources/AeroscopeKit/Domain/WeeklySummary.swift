import Foundation

/// The last seven days of trips finished on this device, from what was actually recorded.
///
/// Only live trips count: never a plan, a preview or a demo. Time without a matching
/// reading stays unknown; nothing is inferred from an average AQI, and no PM2.5 dose
/// is computed because trips record AQI, not concentration.
public struct WeeklySummary: Equatable, Sendable {
    public struct Day: Equatable, Sendable {
        public let start: Date
        public let trips: Int
        public let activeSeconds: Double
    }

    public let trips: Int
    public let activeSeconds: Double
    /// Seconds with a matching reading.
    public let readingSeconds: Double
    /// Seconds at Poor or worse; nil when any counted trip predates this measure.
    public let poorOrWorseSeconds: Double?
    /// Seconds outdoors in the cold; nil when any counted trip predates this measure.
    public let coldSeconds: Double?
    /// Trips with no reading at all (or recorded before reading time was kept).
    public let tripsWithoutReadings: Int
    public let daysWithTrips: Int
    /// Seven days, oldest first, ending today.
    public let days: [Day]

    public static func make(_ history: [TripSummary], now: Date, calendar: Calendar) -> WeeklySummary {
        let today = calendar.startOfDay(for: now)
        let starts = (0..<7).reversed().compactMap { calendar.date(byAdding: .day, value: -$0, to: today) }
        let window = history.filter { $0.source == .live && $0.endedAt <= now && $0.startedAt >= starts[0] }
        let days = starts.map { start in
            let mine = window.filter { calendar.isDate($0.startedAt, inSameDayAs: start) }
            return Day(start: start, trips: mine.count, activeSeconds: mine.reduce(0) { $0 + $1.activeSeconds })
        }
        let poor = window.allSatisfy { $0.secondsAtOrAbovePoor != nil }
            ? window.reduce(0) { $0 + ($1.secondsAtOrAbovePoor ?? 0) } : nil
        return WeeklySummary(
            trips: window.count,
            activeSeconds: window.reduce(0) { $0 + $1.activeSeconds },
            readingSeconds: window.reduce(0) { $0 + ($1.exposedSeconds ?? 0) },
            poorOrWorseSeconds: poor,
            coldSeconds: window.allSatisfy { $0.coldSeconds != nil } && !window.isEmpty ? window.reduce(0) { $0 + ($1.coldSeconds ?? 0) } : nil,
            tripsWithoutReadings: window.filter { ($0.exposedSeconds ?? 0) <= 0 }.count,
            daysWithTrips: days.filter { $0.trips > 0 }.count,
            days: days
        )
    }
}
