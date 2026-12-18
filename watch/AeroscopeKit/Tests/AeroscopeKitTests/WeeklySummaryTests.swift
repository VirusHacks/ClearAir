import XCTest
@testable import AeroscopeKit

final class WeeklySummaryTests: XCTestCase {
    private var calendar: Calendar = {
        var c = Calendar(identifier: .gregorian)
        c.timeZone = TimeZone(identifier: "Asia/Kolkata")!
        return c
    }()
    /// Saturday 19 Dec 2026, 6 pm IST.
    private let now = Date(timeIntervalSince1970: 1_797_685_200)

    /// A finished trip that started `daysAgo` days before now, lasting `minutes`, with readings for `readingMinutes`.
    private func finished(_ daysAgo: Int, minutes: Double, readingMinutes: Double, poorMinutes: Double, source: DataSourceMode = .live) throws -> TripSummary {
        let start = now.addingTimeInterval(-Double(daysAgo) * 86_400 - 3_600)
        var trip = Trip.start(id: UUID().uuidString, at: start, source: source, mode: .walk, originZoneId: nil,
                              destinationZoneId: nil, destinationName: "Office", plannedZoneIds: [])
        let gap = minutes - readingMinutes
        if readingMinutes > 0 {
            // No reading for the first `gap` minutes, then readings: Poor for `poorMinutes`, Moderate after.
            try trip.record(TripSample(at: start.addingTimeInterval(gap * 60), zoneId: "a", zoneName: "a", aqi: 350, geo: nil, world: nil, simulated: false))
            try trip.record(TripSample(at: start.addingTimeInterval((gap + poorMinutes) * 60), zoneId: "b", zoneName: "b", aqi: 150, geo: nil, world: nil, simulated: false))
        }
        try trip.end(at: start.addingTimeInterval(minutes * 60))
        return TripSummary(trip: trip, endedAt: start.addingTimeInterval(minutes * 60))
    }

    func testEmptyWeekSaysNothingWasRecorded() {
        let week = WeeklySummary.make([], now: now, calendar: calendar)
        XCTAssertEqual(week.trips, 0)
        XCTAssertEqual(week.days.count, 7)
        XCTAssertTrue(week.days.allSatisfy { $0.trips == 0 })
        XCTAssertEqual(week.daysWithTrips, 0)
    }

    func testCountsOnlyRecordedLiveTripsInTheLastSevenDays() throws {
        let trips = [
            try finished(0, minutes: 40, readingMinutes: 30, poorMinutes: 20),
            try finished(2, minutes: 20, readingMinutes: 20, poorMinutes: 0),
            try finished(2, minutes: 10, readingMinutes: 0, poorMinutes: 0),
            try finished(3, minutes: 30, readingMinutes: 30, poorMinutes: 30, source: .demo),
            try finished(9, minutes: 50, readingMinutes: 50, poorMinutes: 50),
        ]
        let week = WeeklySummary.make(trips, now: now, calendar: calendar)
        XCTAssertEqual(week.trips, 3)
        XCTAssertEqual(week.activeSeconds, 70 * 60, accuracy: 1)
        XCTAssertEqual(week.readingSeconds, 50 * 60, accuracy: 1, "time without a reading is not filled in")
        XCTAssertEqual(week.poorOrWorseSeconds ?? -1, 20 * 60, accuracy: 1)
        XCTAssertEqual(week.tripsWithoutReadings, 1)
        XCTAssertEqual(week.daysWithTrips, 2)
        XCTAssertEqual(week.days.last?.trips, 1, "today is last")
        XCTAssertEqual(week.days[4].trips, 2)
    }

    func testOlderRecordsWithoutReadingTimeLeaveTheUnknownsUnknown() throws {
        var old = try finished(1, minutes: 30, readingMinutes: 30, poorMinutes: 10)
        old.exposedSeconds = nil
        old.secondsAtOrAbovePoor = nil
        let week = WeeklySummary.make([old], now: now, calendar: calendar)
        XCTAssertEqual(week.trips, 1)
        XCTAssertNil(week.poorOrWorseSeconds)
        XCTAssertEqual(week.tripsWithoutReadings, 1)
    }

    func testSummariesDecodeRecordsSavedBeforeTheNewFields() throws {
        let legacy = #"{"id":"t","source":"live","startedAt":0,"endedAt":600,"activeSeconds":600,"peakAqi":300,"zonesVisited":1,"alertCount":0,"rerouteCount":0}"#
        let summary = try JSONDecoder().decode(TripSummary.self, from: Data(legacy.utf8))
        XCTAssertNil(summary.exposedSeconds)
    }
}

extension WeeklySummaryTests {
    func testHistoryKeepsAFullWeekRatherThanTheLastTenTrips() throws {
        let recent = try (0..<20).map { _ in try finished(1, minutes: 10, readingMinutes: 10, poorMinutes: 0) }
        let old = try finished(9, minutes: 10, readingMinutes: 10, poorMinutes: 0)
        let kept = AeroscopeModel.retained(recent + [old], now: now)
        XCTAssertEqual(kept.count, 20)
    }

    @MainActor func testDeletingTripHistoryRemovesItFromTheDevice() async throws {
        let store = makeTempStore()
        defer { try? FileManager.default.removeItem(at: store.directory) }
        func launch() throws -> AeroscopeModel {
            AeroscopeModel(dependencies: .init(store: store, keychain: KeychainStore(service: "clearair.tests." + UUID().uuidString),
                location: FakeLocation(), notifier: FakeNotifier(), haptics: FakeHaptics(), connectivity: nil,
                dataset: try CityDataset.bundled(), defaultBaseURL: "http://localhost:8787", deviceId: "test", bundleId: "app.clearair.test"),
                plannerOnly: true)
        }
        _ = try launch()  // The first launch on a server clears another server's data.
        store.save([try finished(0, minutes: 10, readingMinutes: 10, poorMinutes: 0)], key: "recentTrips")
        let model = try launch()
        XCTAssertEqual(model.recentTrips.count, 1)
        model.deleteTripHistory()
        XCTAssertTrue(model.recentTrips.isEmpty)
        XCTAssertTrue(try launch().recentTrips.isEmpty)
    }
}
