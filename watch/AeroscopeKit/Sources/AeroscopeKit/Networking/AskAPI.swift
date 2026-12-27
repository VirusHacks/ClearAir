import Foundation

/// Ask ClearAir from the watch: the wearer dictates, the watch sends the text to
/// `POST /v1/ask`, and the reply comes back as text with optional speech.
/// The watch never records audio. Its location goes only when it is inside
/// Delhi, rounded to 3 decimals (about 100 m), and only to answer this question.
public enum AskError: Error, Equatable {
    /// The question was empty, too long or not understood as a request.
    case invalid(String)
    /// Every AI provider failed or ran out of time: the server's own message.
    case unavailable(String)
    case rateLimited
    case server(Int)
}

public struct AskReply: Sendable, Equatable {
    public let reply: String
    public let lang: String
    public let intent: String
    /// "model": AI worded the answer from ClearAir's facts, every number checked. "rules": fixed wording.
    public let replyBy: String
    /// A WAV file, when the server could speak the answer.
    public let audio: Data?
    /// Set when the answer came from test data.
    public let testLabel: String?

    public var isHindi: Bool { lang == "hi" }
}

extension AskReply: Decodable {
    private enum CodingKeys: String, CodingKey { case reply, lang, intent, replyBy, audio, test }
    private struct Audio: Decodable { let mimeType: String; let data: String }
    private struct Test: Decodable { let label: String }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        reply = try c.decode(String.self, forKey: .reply)
        lang = try c.decodeIfPresent(String.self, forKey: .lang) ?? "en"
        intent = try c.decodeIfPresent(String.self, forKey: .intent) ?? "other"
        replyBy = try c.decodeIfPresent(String.self, forKey: .replyBy) ?? "rules"
        let audio = try c.decodeIfPresent(Audio.self, forKey: .audio)
        self.audio = audio.flatMap { $0.mimeType == "audio/wav" ? Data(base64Encoded: $0.data) : nil }
        testLabel = try c.decodeIfPresent(Test.self, forKey: .test)?.label
    }
}

public struct AskAPI: Sendable {
    /// The server's own limit on a typed question.
    public static let maxCharacters = 300
    /// The server answers within 24 s; leave room for a slow connection.
    public static let timeout: TimeInterval = 32

    /// The box the server accepts locations in (lib/live-data/city.ts).
    static let delhi = (minLat: 28.4, maxLat: 28.9, minLon: 76.83, maxLon: 77.35)

    public let base: URL
    public let send: HTTPSend

    public init(base: URL, send: @escaping HTTPSend = SafetyAPI.urlSession) {
        self.base = base
        self.send = send
    }

    /// "lat,lon" rounded to about 100 m, or nil outside Delhi (the question is still answered).
    public static func location(_ point: GeoPoint?) -> String? {
        guard let p = point, p.lat >= delhi.minLat, p.lat <= delhi.maxLat, p.lon >= delhi.minLon, p.lon <= delhi.maxLon else { return nil }
        let r3 = { (v: Double) in String(format: "%.3f", (v * 1000).rounded() / 1000) }
        return "\(r3(p.lat)),\(r3(p.lon))"
    }

    /// Hindi when the question is written in Devanagari (watch dictation in Hindi is).
    public static func language(of text: String) -> String {
        text.unicodeScalars.contains { (0x0900...0x097F).contains($0.value) } ? "hi" : "en"
    }

    /// The question, cleaned the way the server cleans it; nil when there is nothing to send.
    public static func clean(_ text: String) -> String? {
        let t = text.split(whereSeparator: \.isWhitespace).joined(separator: " ")
        return t.isEmpty ? nil : String(t.prefix(maxCharacters))
    }

    func body(_ text: String, near: GeoPoint?, speak: Bool) throws -> Data {
        var json: [String: Any] = ["text": text, "lang": Self.language(of: text), "speak": speak]
        if let at = Self.location(near) { json["at"] = at }
        return try JSONSerialization.data(withJSONObject: json, options: [.sortedKeys])
    }

    public func ask(_ question: String, near: GeoPoint?, speak: Bool = true) async throws -> AskReply {
        guard let text = Self.clean(question) else { throw AskError.invalid("Say or type a question.") }
        var r = URLRequest(url: base.appendingPathComponent("v1/ask"), cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: Self.timeout)
        r.httpMethod = "POST"
        r.setValue("watch", forHTTPHeaderField: "x-aeroscope-client")
        r.setValue("application/json", forHTTPHeaderField: "Content-Type")
        r.httpBody = try body(text, near: near, speak: speak)
        let (data, status) = try await send(r)
        let message = { (fallback: String) in
            ((try? JSONSerialization.jsonObject(with: data)) as? [String: Any])?["error"] as? String ?? fallback
        }
        switch status {
        case 200: return try JSONDecoder().decode(AskReply.self, from: data)
        case 400: throw AskError.invalid(message("ClearAir couldn't use that question."))
        case 429: throw AskError.rateLimited
        case 503: throw AskError.unavailable(message("Ask ClearAir is unavailable right now."))
        default: throw AskError.server(status)
        }
    }
}
