import XCTest
@testable import AeroscopeKit

/// Records every request the safety client makes and answers by path.
final class FakeHTTP: @unchecked Sendable {
    var requests: [URLRequest] = []
    var replies: [String: (Int, String)] = [:]
    var offline = false
    lazy var send: HTTPSend = { [unowned self] request in
        self.requests.append(request)
        if self.offline { throw URLError(.notConnectedToInternet) }
        let reply = self.replies[request.url!.path] ?? (404, "{}")
        return (Data(reply.1.utf8), reply.0)
    }
    func bodies(_ path: String) -> [[String: Any]] {
        requests.filter { $0.url?.path == path }.compactMap { $0.httpBody }.compactMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] }
    }
}

final class Clock: @unchecked Sendable { var now = Date(timeIntervalSince1970: 1_797_700_000) }

@MainActor
final class SafetyModelTests: XCTestCase {
    private var store: FileStore!
    private var http: FakeHTTP!
    private var clock: Clock!
    private var location: FakeLocation!
    private let winterJSON = (try? String(contentsOf: Bundle.module.url(forResource: "winter", withExtension: "json", subdirectory: "Fixtures")!, encoding: .utf8)) ?? "{}"
    private let tripJSON = #"{"version":1,"generatedAt":"2026-12-19T16:30:00.000Z","glance":{"title":"T","actions":[],"fog":"F","source":"S"},"samples":[{"lat":28.613,"lon":77.229,"aqi":300}],"cold":{"feelsLikeMinC":3,"feelsLikeMaxC":5,"coldMinutes":40,"layers":true,"level":"cold-wave","text":"Wear layers; cover your head and hands"}}"#

    override func setUp() async throws {
        store = makeTempStore()
        http = FakeHTTP()
        clock = Clock()
        location = FakeLocation()
        http.replies["/v1/winter"] = (200, winterJSON)
        http.replies["/v1/trip"] = (200, tripJSON)
        http.replies["/v1/checkin/alert"] = (200, #"{"sent":1,"contacts":1}"#)
    }
    override func tearDown() async throws { try? FileManager.default.removeItem(at: store.directory) }

    private func launch() async throws -> AeroscopeModel {
        let keychain = KeychainStore(service: "clearair.tests." + UUID().uuidString)
        let clock = self.clock!
        func make() -> AeroscopeModel {
            AeroscopeModel(dependencies: .init(store: store, keychain: keychain, location: location, notifier: FakeNotifier(), haptics: FakeHaptics(),
                connectivity: nil, dataset: try! CityDataset.bundled(), clock: { clock.now }, defaultBaseURL: "http://localhost:8787",
                deviceId: "test", bundleId: "app.clearair.test", safetyHTTP: http.send), plannerOnly: true)
        }
        _ = make() // The first launch on a server clears another server's data.
        store.save(try JSONDecoder().decode(SavedCommute.self, from: Data(#"{"from":"28.613,77.229","to":"28.632,77.219","mode":"walk"}"#.utf8)), key: "clearair.plan")
        try keychain.saveTokens(.dev("dev.asha", username: "asha", email: nil, now: clock.now))
        let model = make()
        model.wearerName = "Asha"
        return model
    }

    private func startColdTrip(_ model: AeroscopeModel) async {
        await model.prepareCommute()
        model.startCommute()
        location.onUpdate?(LocationFix(point: GeoPoint(lat: 28.61324, lon: 77.22951), at: clock.now, accuracyMeters: 12, simulated: false))
    }

    func testPlannerTripPausesResumesAndSavesOnlyLocalHistory() async throws {
        let model = try await launch()
        await startColdTrip(model)
        XCTAssertEqual(model.trip?.phase, .active)
        clock.now += 120
        await model.pauseTrip()
        XCTAssertEqual(model.trip?.phase, .paused)
        clock.now += 90
        await model.resumeTrip()
        XCTAssertEqual(model.trip?.phase, .active)
        clock.now += 60
        XCTAssertEqual(model.trip?.activeDuration(at: clock.now), 180)
        await model.endTrip()
        XCTAssertNil(model.trip)
        XCTAssertEqual(model.recentTrips.count, 1)
        XCTAssertTrue(http.requests.allSatisfy { $0.httpMethod == "GET" })
    }

    func testDisconnectClearsWinterAndDoesNotSendTheOldFixAgain() async throws {
        let model = try await launch()
        await startColdTrip(model)
        XCTAssertNotNil(model.winter)
        await model.signOut()
        XCTAssertNil(model.winter)
        XCTAssertNil(model.safetyFix)
        let requests = http.requests.count
        await model.refreshWinter()
        XCTAssertEqual(http.requests.count, requests)
    }

    func testTripFailureStillRefreshesWinterOnceAndRecovers() async throws {
        let model = try await launch()
        http.replies["/v1/trip"] = (503, "{}")
        await model.prepareCommute()
        XCTAssertTrue(model.answerFailed)
        XCTAssertNotNil(model.winter)
        XCTAssertEqual(http.requests.filter { $0.url?.path == "/v1/winter" }.count, 1)
        http.replies["/v1/trip"] = (200, tripJSON)
        await model.refreshCommute()
        XCTAssertNotNil(model.answer)
        XCTAssertFalse(model.answerFailed)
        XCTAssertEqual(http.requests.filter { $0.url?.path == "/v1/winter" }.count, 2)
    }

    func testWinterIsAskedForWithARoundedPointAndTheWatchHeader() async throws {
        let model = try await launch()
        await model.prepareCommute()
        location.onUpdate?(LocationFix(point: GeoPoint(lat: 28.61324, lon: 77.22951), at: clock.now, accuracyMeters: 12, simulated: false))
        await model.refreshWinter()
        let request = try XCTUnwrap(http.requests.last { $0.url?.path == "/v1/winter" }, "the latest request uses the fix")
        XCTAssertEqual(URLComponents(url: request.url!, resolvingAgainstBaseURL: false)?.queryItems?.first { $0.name == "at" }?.value, "28.613,77.230")
        XCTAssertEqual(request.value(forHTTPHeaderField: "x-aeroscope-client"), "watch")
        XCTAssertEqual(model.winter?.district.name, "New Delhi")
    }

    func testAnUnansweredCheckInSendsOneAlertWithTheFullFixAndToken() async throws {
        let model = try await launch()
        await startColdTrip(model)
        clock.now += 20 * 60
        await model.safetyTick()
        guard case .asking = model.checkIn.state else { return XCTFail("expected a check-in, got \(model.checkIn.state)") }
        clock.now += 61
        await model.safetyTick()
        await model.safetyTick()
        let alerts = http.requests.filter { $0.url?.path == "/v1/checkin/alert" }
        XCTAssertEqual(alerts.count, 1)
        XCTAssertEqual(alerts[0].value(forHTTPHeaderField: "Authorization"), "Bearer dev.asha")
        let body = try XCTUnwrap(http.bodies("/v1/checkin/alert").first)
        XCTAssertEqual(body["reason"] as? String, "no-movement")
        XCTAssertEqual(body["wearer"] as? String, "Asha")
        let loc = try XCTUnwrap(body["location"] as? [String: Any])
        XCTAssertEqual(loc["lat"] as? Double, 28.61324)
        XCTAssertEqual(loc["accuracyM"] as? Double, 12)
        XCTAssertTrue(body["heartRateBpm"] is NSNull)
        guard case .sent(_, let count) = model.checkIn.state else { return XCTFail("expected sent") }
        XCTAssertEqual(count, 1)
        XCTAssertFalse(String(decoding: (try? Data(contentsOf: store.directory.appendingPathComponent("trip.json"))) ?? Data(), as: UTF8.self).contains("28.61324"), "the fix is never stored")
    }

    func testAskingRequestsAFreshFixAndAnUnnamedWearerIsSentAsEmpty() async throws {
        let model = try await launch()
        model.wearerName = ""
        await startColdTrip(model)
        let before = location.fixRequests
        clock.now += 20 * 60
        await model.safetyTick()
        XCTAssertGreaterThan(location.fixRequests, before, "a fresh fix for the alert")
        clock.now += 61
        await model.safetyTick()
        XCTAssertEqual(http.bodies("/v1/checkin/alert").first?["wearer"] as? String, "")
    }

    func testImOKSendsNothing() async throws {
        let model = try await launch()
        await startColdTrip(model)
        clock.now += 20 * 60
        await model.safetyTick()
        model.imOK()
        clock.now += 61
        await model.safetyTick()
        XCTAssertTrue(http.requests.filter { $0.url?.path == "/v1/checkin/alert" }.isEmpty)
    }

    func testSendHelpWorksWithoutAnyPermissionAndRetriesWhenOffline() async throws {
        location.authorization = .denied
        let model = try await launch()
        await model.prepareCommute()
        model.startCommute()
        http.offline = true
        await model.sendHelp()
        guard case .failed = model.checkIn.state else { return XCTFail("expected failed, got \(model.checkIn.state)") }
        http.offline = false
        await model.safetyTick()
        XCTAssertEqual(http.bodies("/v1/checkin/alert").last?["reason"] as? String, "manual")
        XCTAssertTrue(http.bodies("/v1/checkin/alert").last?["location"] is NSNull)
        guard case .sent = model.checkIn.state else { return XCTFail("expected sent after retry") }
    }

    func testRejectedOrUndeliveredAlertsNeverReportSuccess() async throws {
        let model = try await launch()
        await startColdTrip(model)
        let failures: [(Int, String, AlertFailure)] = [
            (200, #"{"sent":0,"contacts":2}"#, .undelivered),
            (429, "{}", .rateLimited), (503, "{}", .unavailable), (401, "{}", .signInRequired)
        ]
        for (status, body, failure) in failures {
            http.replies["/v1/checkin/alert"] = (status, body)
            await model.sendHelp()
            XCTAssertEqual(model.checkIn.state, .notSent(failure))
            let attempts = http.requests.count
            await model.safetyTick()
            XCTAssertEqual(http.requests.count, attempts, "Do not keep resending a rejected alert")
            model.dismissCheckIn()
        }
        http.replies["/v1/checkin/alert"] = (200, #"{"sent":1,"contacts":1}"#)
        await model.sendHelp()
        guard case .sent(_, 1) = model.checkIn.state else { return XCTFail("Expected a successful delivery") }
    }

    func testNoConfirmedContactsIsSaidPlainly() async throws {
        http.replies["/v1/checkin/alert"] = (200, #"{"sent":0,"contacts":0}"#)
        let model = try await launch()
        await model.prepareCommute()
        model.startCommute()
        await model.sendHelp()
        XCTAssertEqual(model.checkIn.state, .notSent(.noContacts))
    }

    func testColdMinutesAreKeptOnTheTripAndNudgesArrive() async throws {
        let model = try await launch()
        await startColdTrip(model)
        for _ in 0..<20 {
            clock.now += 60
            location.onUpdate?(LocationFix(point: GeoPoint(lat: 28.614 + Double.random(in: 0...0.01), lon: 77.23), at: clock.now, accuracyMeters: 10, simulated: false))
            await model.safetyTick()
        }
        XCTAssertEqual(model.trip?.exposure.coldSeconds ?? 0, 20 * 60, accuracy: 61)
        XCTAssertTrue(model.showColdNudge)
        guard case .idle = model.checkIn.state else { return XCTFail("moving people aren't asked") }
    }
}
