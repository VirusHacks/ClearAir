import XCTest
@testable import AeroscopeKit

final class ClearAirTests: XCTestCase {
    func testApprovedTripAndGlanceUseServerText() throws {
        let data = Data(#"{"status":"approved","trip":{"from":"28.613,77.229","to":"28.632,77.219","mode":"car"}}"#.utf8)
        let approval = try JSONDecoder().decode(PairingStatus.self, from: data)
        XCTAssertEqual(approval.trip?.mode, "car")
        let response = Data(#"{"version":1,"generatedAt":"2026-12-18T12:00:00.000Z","glance":{"title":"Poor on your trip","actions":["First","Second"],"fog":"Fog line","source":"Stations · 10 min ago"},"samples":[]}"#.utf8)
        let answer = try AeroscopeJSON.decoder().decode(CommuteAnswer.self, from: response)
        XCTAssertEqual(answer.glance.lines, ["Poor on your trip","First","Second","Fog line"])
        XCTAssertEqual(answer.glance.reminder, "Poor on your trip · First")
    }
    func testMissingDataDoesNotInventAdvice() throws {
        let response = Data(#"{"title":"Air data unavailable","actions":[],"fog":"No fog forecast","source":"Unavailable"}"#.utf8)
        let card = try JSONDecoder().decode(CommuteAnswer.Glance.self, from: response)
        XCTAssertEqual(card.lines, ["Air data unavailable","No fog forecast"])
        XCTAssertEqual(card.reminder, "Air data unavailable")
    }
}

extension ClearAirTests {
    func testTripSamplingSkipsDistantFixesAndMissingAir() throws {
        let response = Data(#"{"version":1,"generatedAt":"2026-12-18T12:00:00Z","glance":{"title":"Unavailable","actions":[],"fog":"Fog","source":"Test data"},"samples":[{"lat":28.613,"lon":77.229,"aqi":null},{"lat":28.632,"lon":77.219,"aqi":330}]}"#.utf8)
        let answer = try AeroscopeJSON.decoder().decode(CommuteAnswer.self, from: response)
        XCTAssertEqual(answer.nearest(GeoPoint(lat: 28.613, lon: 77.229)), 0)
        XCTAssertNil(answer.samples[0].aqi)
        XCTAssertNil(answer.nearest(GeoPoint(lat: 29, lon: 77)))
        var trip = Trip.start(at: answer.generatedAt, source: .live, mode: .walk,
                              originZoneId: nil, destinationZoneId: nil, destinationName: nil, plannedZoneIds: [])
        try trip.record(.init(at: answer.generatedAt, zoneId: "a", zoneName: "Sample", aqi: 330, geo: nil, world: nil, simulated: false))
        trip.stopSampling(at: answer.generatedAt.addingTimeInterval(10))
        try trip.end(at: answer.generatedAt.addingTimeInterval(120))
        XCTAssertEqual(trip.exposure.exposedSeconds, 10)
        XCTAssertNil(trip.lastSample)
    }

    func testPairedTimeRollsToNextDepartureInIndia() throws {
        let data = Data(#"{"from":"28.613,77.229","to":"28.632,77.219","mode":"walk","leave":"2026-12-18T02:30:00Z","purpose":"school"}"#.utf8)
        let plan = try AeroscopeJSON.decoder().decode(SavedCommute.self, from: data)
        let next = try plan.request(base: XCTUnwrap(URL(string:"https://example.test")), now: XCTUnwrap(AeroscopeJSON.parseDate("2026-12-18T04:00:00Z")))
        let url = try XCTUnwrap(next.url)
        XCTAssertEqual(url.path, "/v1/trip")
        XCTAssertTrue(url.absoluteString.contains("2026-12-19T02:30"))
        XCTAssertTrue(url.absoluteString.contains("purpose=school"))
    }
}

extension ClearAirTests {
    @MainActor func testSavedTripRestoresWithoutAuthAndNeverMovesToAnotherServer() async throws {
        let store = makeTempStore()
        defer { try? FileManager.default.removeItem(at: store.directory) }
        let base = "http://localhost:8787"
        let dataset = try CityDataset.bundled()
        func launch(_ endpoint: String) -> AeroscopeModel {
            AeroscopeModel(dependencies: .init(store: store, keychain: KeychainStore(service: "clearair.tests." + UUID().uuidString),
                location: FakeLocation(), notifier: FakeNotifier(), haptics: FakeHaptics(), connectivity: nil,
                dataset: dataset, defaultBaseURL: endpoint, deviceId: "test", bundleId: "app.clearair.test"), plannerOnly: true)
        }
        let saved = Data(#"{"from":"28.613,77.229","to":"28.632,77.219","mode":"walk"}"#.utf8)
        let trip = try JSONDecoder().decode(SavedCommute.self, from: saved)
        _ = launch(base)
        store.save(trip, key: "clearair.plan")
        let restored = launch(base)
        XCTAssertEqual(restored.commute, trip)
        await restored.signOut()
        XCTAssertNil(launch(base).commute)
        store.save(trip, key: "clearair.plan")
        XCTAssertNil(launch("https://other.example.test").commute)
        XCTAssertNil(launch("https://other.example.test").commute)
    }
}
