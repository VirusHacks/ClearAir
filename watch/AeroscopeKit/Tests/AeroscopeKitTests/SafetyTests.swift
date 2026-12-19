import XCTest
@testable import AeroscopeKit

final class SafetyTests: XCTestCase {
    private let t0 = Date(timeIntervalSince1970: 1_797_700_000)
    private func at(_ minutes: Double) -> Date { t0.addingTimeInterval(minutes * 60) }

    func testPairedDevelopmentSessionKeepsOnlyAccountIDInSubject() {
        let session = AuthTokens.dev("dev.asha.local-session", username: "asha", email: nil, now: t0)
        XCTAssertEqual(session.sub, "asha")
        XCTAssertEqual(session.accessToken, "dev.asha.local-session")
    }

    // MARK: Decoding

    func testTripAnswerDecodesWithAndWithoutCold() throws {
        let base = #"{"version":1,"generatedAt":"2026-12-19T16:30:00.000Z","glance":{"title":"T","actions":[],"fog":"F","source":"S"},"samples":[]"#
        let without = try AeroscopeJSON.decoder().decode(CommuteAnswer.self, from: Data((base + "}").utf8))
        XCTAssertNil(without.cold)
        let with = try AeroscopeJSON.decoder().decode(CommuteAnswer.self, from: Data((base + #","cold":{"feelsLikeMinC":3,"feelsLikeMaxC":5,"coldMinutes":40,"layers":true,"level":"cold-wave","text":"Wear layers; cover your head and hands","basis":"forecast","source":"Open-Meteo","issuedAt":"2026-12-19T16:00:00.000Z"}}"#).utf8))
        XCTAssertEqual(with.cold?.layers, true)
        XCTAssertEqual(with.cold?.text, "Wear layers; cover your head and hands")
        XCTAssertEqual(with.cold?.feelsLikeMinC, 3)
    }

    func testWinterAnswerDecodesTheServerResponse() throws {
        let url = try XCTUnwrap(Bundle.module.url(forResource: "winter", withExtension: "json", subdirectory: "Fixtures"))
        let winter = try AeroscopeJSON.decoder().decode(WinterAnswer.self, from: Data(contentsOf: url))
        XCTAssertEqual(winter.district.name, "New Delhi")
        XCTAssertEqual(winter.cold?.level, "cold-wave")
        XCTAssertEqual(winter.cold?.feelsLikeC, 3)
        XCTAssertEqual(winter.text.level.en, "Cold wave tonight")
        XCTAssertNotNil(winter.text.layers)
        XCTAssertEqual(winter.shelters.first?.name, "GTB chowk Near GTB Hospital")
        XCTAssertEqual(winter.shelters.first?.lastNightText.en.contains("17 of 50"), true)
        XCTAssertEqual(winter.warmPlaces.first?.name, "Khan Market")
        XCTAssertEqual(winter.helplines.first?.phone, "14461")
        XCTAssertNotNil(winter.test)
        XCTAssertTrue(winter.isCold)
    }

    // MARK: Cold minutes and nudges

    func testColdMinutesAccrueOnlyOnAnActiveColdTrip() {
        var c = ColdTracker()
        c.tick(at: at(0), active: true, cold: true)
        c.tick(at: at(10), active: true, cold: true)
        c.tick(at: at(15), active: false, cold: true)
        c.tick(at: at(20), active: true, cold: false)
        c.tick(at: at(25), active: true, cold: true)
        XCTAssertEqual(c.coldSeconds, 15 * 60, accuracy: 1, "paused or mild stretches don't count")
    }

    func testNudgesAfterTwentyColdMinutesThenAtMostEveryThirty() {
        var c = ColdTracker()
        c.tick(at: at(0), active: true, cold: true)
        c.tick(at: at(19), active: true, cold: true)
        XCTAssertFalse(c.nudgeDue(at: at(19)))
        c.tick(at: at(20), active: true, cold: true)
        XCTAssertTrue(c.nudgeDue(at: at(20)))
        c.tick(at: at(40), active: true, cold: true)
        XCTAssertFalse(c.nudgeDue(at: at(40)))
        c.tick(at: at(50), active: true, cold: true)
        XCTAssertTrue(c.nudgeDue(at: at(50)))
    }

    // MARK: Check-in

    func testStillnessAsksAfterTwentyMinutesOnlyInTheCold() {
        var m = CheckInMachine()
        XCTAssertNil(m.update(at: at(19), tripActive: true, cold: true, lastMovedAt: at(0)))
        XCTAssertEqual(m.state, .idle)
        var mild = CheckInMachine()
        XCTAssertNil(mild.update(at: at(40), tripActive: true, cold: false, lastMovedAt: at(0)))
        XCTAssertEqual(mild.state, .idle)
        XCTAssertNil(m.update(at: at(20), tripActive: true, cold: true, lastMovedAt: at(0)))
        XCTAssertEqual(m.state, .asking(reason: .noMovement, deadline: at(21)))
    }

    func testAnUnansweredCheckInAlertsExactlyOnce() {
        var m = CheckInMachine()
        _ = m.update(at: at(20), tripActive: true, cold: true, lastMovedAt: at(0))
        XCTAssertNil(m.update(at: at(20.5), tripActive: true, cold: true, lastMovedAt: at(0)))
        XCTAssertEqual(m.update(at: at(21), tripActive: true, cold: true, lastMovedAt: at(0)), .alert(.noMovement))
        XCTAssertEqual(m.state, .sending(reason: .noMovement))
        XCTAssertNil(m.update(at: at(22), tripActive: true, cold: true, lastMovedAt: at(0)))
        m.delivered(at: at(22), count: 1)
        XCTAssertEqual(m.state, .sent(at: at(22), count: 1))
        XCTAssertNil(m.update(at: at(45), tripActive: true, cold: true, lastMovedAt: at(0)), "one alert per episode")
    }

    func testImOKSendsNothingAndSnoozesTwentyMinutes() {
        var m = CheckInMachine()
        _ = m.update(at: at(20), tripActive: true, cold: true, lastMovedAt: at(0))
        m.imOK(at: at(20.2))
        XCTAssertEqual(m.state, .idle)
        XCTAssertNil(m.update(at: at(21), tripActive: true, cold: true, lastMovedAt: at(0)))
        XCTAssertNil(m.update(at: at(39), tripActive: true, cold: true, lastMovedAt: at(0)))
        XCTAssertEqual(m.state, .idle)
        _ = m.update(at: at(40.2), tripActive: true, cold: true, lastMovedAt: at(0))
        XCTAssertEqual(m.state, .asking(reason: .noMovement, deadline: at(41.2)))
    }

    func testPausingTheTripCancelsTheQuestion() {
        var m = CheckInMachine()
        _ = m.update(at: at(20), tripActive: true, cold: true, lastMovedAt: at(0))
        XCTAssertNil(m.update(at: at(20.5), tripActive: false, cold: true, lastMovedAt: at(0)))
        XCTAssertEqual(m.state, .idle)
        XCTAssertNil(m.update(at: at(22), tripActive: false, cold: true, lastMovedAt: at(0)))
    }

    func testSendHelpAndFallsAreAlwaysAvailable() {
        var m = CheckInMachine()
        XCTAssertEqual(m.sendHelp(), .alert(.manual))
        XCTAssertEqual(m.state, .sending(reason: .manual))
        var f = CheckInMachine()
        f.fall(at: at(5))
        XCTAssertEqual(f.state, .asking(reason: .fall, deadline: at(6)))
        XCTAssertEqual(f.update(at: at(6), tripActive: true, cold: true, lastMovedAt: at(5)), .alert(.fall))
    }

    func testAFailedSendCanBeRetried() {
        var m = CheckInMachine()
        _ = m.sendHelp()
        m.failed(reason: .manual)
        XCTAssertEqual(m.state, .failed(reason: .manual))
        XCTAssertEqual(m.retry(), .alert(.manual))
        XCTAssertEqual(m.state, .sending(reason: .manual))
    }

    // MARK: Weekly summary

    func testWeeklySummaryAddsColdTimeAndLeavesOlderRecordsUnknown() throws {
        var trip = Trip.start(id: "a", at: at(0), source: .live, mode: .walk, originZoneId: nil, destinationZoneId: nil, destinationName: nil, plannedZoneIds: [])
        trip.exposure.coldSeconds = 600
        try trip.end(at: at(30))
        let summary = TripSummary(trip: trip, endedAt: at(30))
        XCTAssertEqual(summary.coldSeconds, 600)
        let week = WeeklySummary.make([summary], now: at(60), calendar: .current)
        XCTAssertEqual(week.coldSeconds, 600)
        var old = summary
        old.coldSeconds = nil
        XCTAssertNil(WeeklySummary.make([summary, old], now: at(60), calendar: .current).coldSeconds)
    }
}
