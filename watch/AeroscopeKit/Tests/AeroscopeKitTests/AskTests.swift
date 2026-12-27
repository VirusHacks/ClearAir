import XCTest
@testable import AeroscopeKit

final class AskTests: XCTestCase {
    private let base = URL(string: "https://api.example.test")!

    /// Captures the request and answers with a fixed status and body.
    private final class Capture: @unchecked Sendable { var request: URLRequest? }
    private func api(_ status: Int, _ json: String, capture: Capture = Capture()) -> AskAPI {
        AskAPI(base: base, send: { request in
            capture.request = request
            return (Data(json.utf8), status)
        })
    }
    private func sentJSON(_ capture: Capture) throws -> [String: Any] {
        try XCTUnwrap(JSONSerialization.jsonObject(with: XCTUnwrap(capture.request?.httpBody)) as? [String: Any])
    }

    func testSendsTextRoundedLocationAndLanguageOnly() async throws {
        let capture = Capture()
        let wav = Data([82, 73, 70, 70]).base64EncodedString()
        let reply = try await api(200, #"{"version":1,"reply":"Yamuna Pushta is 1.2 km away.","lang":"en","intent":"shelter","replyBy":"rules","audio":{"mimeType":"audio/wav","data":"\#(wav)"},"heard":null,"card":null}"#, capture: capture)
            .ask("  shelter   near me ", near: GeoPoint(lat: 28.613_456, lon: 77.229_012))
        XCTAssertEqual(reply.reply, "Yamuna Pushta is 1.2 km away.")
        XCTAssertEqual(reply.audio, Data([82, 73, 70, 70]))
        XCTAssertFalse(reply.isHindi)
        let r = try XCTUnwrap(capture.request)
        XCTAssertEqual(r.url?.path, "/v1/ask")
        XCTAssertEqual(r.httpMethod, "POST")
        XCTAssertEqual(r.timeoutInterval, AskAPI.timeout)
        let body = try sentJSON(capture)
        XCTAssertEqual(body["text"] as? String, "shelter near me")
        XCTAssertEqual(body["at"] as? String, "28.613,77.229")
        XCTAssertEqual(body["lang"] as? String, "en")
        XCTAssertEqual(body["speak"] as? Bool, true)
        XCTAssertEqual(Set(body.keys), ["text", "at", "lang", "speak"])
    }

    func testLeavesOutALocationOutsideDelhiOrMissing() async throws {
        XCTAssertNil(AskAPI.location(GeoPoint(lat: 19.07, lon: 72.87)))
        XCTAssertNil(AskAPI.location(nil))
        let capture = Capture()
        _ = try await api(200, #"{"reply":"Ok","lang":"en"}"#, capture: capture).ask("cold tonight", near: GeoPoint(lat: 19.07, lon: 72.87))
        XCTAssertNil(try sentJSON(capture)["at"])
    }

    func testHindiDictationAsksInHindi() async throws {
        XCTAssertEqual(AskAPI.language(of: "कश्मीरी गेट के पास रैन बसेरा"), "hi")
        XCTAssertEqual(AskAPI.language(of: "Kashmere Gate ke paas shelter"), "en")
        let reply = try await api(200, #"{"reply":"पास में रैन बसेरा।","lang":"hi","intent":"shelter","replyBy":"model","audio":null}"#).ask("रैन बसेरा", near: nil)
        XCTAssertTrue(reply.isHindi)
        XCTAssertNil(reply.audio)
        XCTAssertEqual(reply.replyBy, "model")
    }

    func testCleansAndCapsTheQuestion() {
        XCTAssertNil(AskAPI.clean(" \n "))
        XCTAssertEqual(AskAPI.clean(String(repeating: "a", count: 400))?.count, AskAPI.maxCharacters)
    }

    func testEmptyQuestionNeverReachesTheServer() async {
        let capture = Capture()
        do {
            _ = try await api(200, "{}", capture: capture).ask("   ", near: nil)
            XCTFail("expected an error")
        } catch {
            XCTAssertEqual(error as? AskError, .invalid("Say or type a question."))
        }
        XCTAssertNil(capture.request)
    }

    func testServerErrorsBecomeClearStates() async {
        let cases: [(Int, String, AskError)] = [
            (400, #"{"error":"text must be at most 300 characters"}"#, .invalid("text must be at most 300 characters")),
            (503, #"{"error":"Ask ClearAir is unavailable right now. Please use the buttons below."}"#, .unavailable("Ask ClearAir is unavailable right now. Please use the buttons below.")),
            (429, #"{"message":"Too Many Requests"}"#, .rateLimited),
            (500, "oops", .server(500)),
        ]
        for (status, body, expected) in cases {
            do {
                _ = try await api(status, body).ask("cold tonight", near: nil)
                XCTFail("expected \(expected)")
            } catch {
                XCTAssertEqual(error as? AskError, expected)
            }
        }
    }

    func testIgnoresAudioThatIsNotWav() throws {
        let reply = try JSONDecoder().decode(AskReply.self, from: Data(#"{"reply":"Ok","audio":{"mimeType":"audio/mpeg","data":"AAAA"},"test":{"fixture":"poor","label":"Test data"}}"#.utf8))
        XCTAssertNil(reply.audio)
        XCTAssertEqual(reply.testLabel, "Test data")
    }
}
