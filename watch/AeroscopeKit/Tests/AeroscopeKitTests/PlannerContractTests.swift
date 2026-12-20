import XCTest
@testable import AeroscopeKit

/// Read-only. Uses the same request builders and decoders as the watch.
final class PlannerContractTests: XCTestCase {
    func testPlannerAndWinterResponses() async throws {
        guard let raw = ProcessInfo.processInfo.environment["CLEARAIR_CHECK_API"], let base = URL(string: raw) else {
            throw XCTSkip("Set CLEARAIR_CHECK_API to check a running ClearAir API")
        }
        let config = try await PairingClient(baseURL: base).clientConfig()
        if base.scheme == "https" {
            XCTAssertFalse(config.isDevServer)
            XCTAssertFalse(config.cognito.watchClientId.isEmpty)
            XCTAssertFalse(config.cognito.webClientId.isEmpty)
        }
        let trip = SavedCommute(from: "28.613,77.229", to: "28.632,77.219", mode: "walk",
                                leave: nil, purpose: nil, fixture: nil)
        let answer = try await trip.answer(base: base, now: Date())
        XCTAssertFalse(answer.glance.title.isEmpty)
        XCTAssertFalse(answer.glance.fog.isEmpty)
        XCTAssertFalse(answer.samples.isEmpty)
        let winter = try await SafetyAPI(base: base).winter(at: GeoPoint(lat: 28.613, lon: 77.229))
        XCTAssertEqual(winter.version, 1)
        XCTAssertFalse(winter.district.name.isEmpty)
        XCTAssertFalse(winter.text.level.en.isEmpty)
        XCTAssertNil(winter.test)
    }
}
