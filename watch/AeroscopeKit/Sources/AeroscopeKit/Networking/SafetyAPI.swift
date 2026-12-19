import Foundation

/// One HTTP exchange: injectable because watchOS ignores custom URLProtocols.
public typealias HTTPSend = @Sendable (URLRequest) async throws -> (Data, Int)

public enum SafetyError: Error, Equatable {
    case rateLimited(retryAfter: Int)
    case notConfigured
    case server(Int)
}

public struct CheckInResult: Decodable, Sendable, Equatable {
    public let sent: Int
    public let contacts: Int
}

public struct ContactSummary: Decodable, Sendable, Equatable {
    public let contactId: String
    public let kind: String
    public let label: String
    public let status: String
}

/// POST /v1/checkin/alert. The full fix travels only here, only when an alert fires.
public struct CheckInAlertBody: Encodable, Sendable {
    public struct Location: Encodable, Sendable {
        public let lat: Double
        public let lon: Double
        public let accuracyM: Double?
    }
    public let wearer: String
    public let reason: CheckInReason
    public let at: Date
    public let location: Location?
    public let feelsLikeC: Double?
    public let heartRateBpm: Double?

    enum CodingKeys: String, CodingKey { case wearer, reason, at, location, feelsLikeC, heartRateBpm }
    /// Unknowns are sent as null, never left out.
    public func encode(to encoder: Encoder) throws {
        var c = encoder.container(keyedBy: CodingKeys.self)
        try c.encode(wearer, forKey: .wearer)
        try c.encode(reason, forKey: .reason)
        try c.encode(at, forKey: .at)
        if let location { try c.encode(location, forKey: .location) } else { try c.encodeNil(forKey: .location) }
        if let feelsLikeC { try c.encode(feelsLikeC, forKey: .feelsLikeC) } else { try c.encodeNil(forKey: .feelsLikeC) }
        if let heartRateBpm { try c.encode(heartRateBpm, forKey: .heartRateBpm) } else { try c.encodeNil(forKey: .heartRateBpm) }
    }
}

public struct SafetyAPI: Sendable {
    public let base: URL
    public let send: HTTPSend

    public static let urlSession: HTTPSend = { request in
        let session = URLSession(configuration: .ephemeral)
        defer { session.finishTasksAndInvalidate() }
        let (data, response) = try await session.data(for: request)
        return (data, (response as? HTTPURLResponse)?.statusCode ?? 0)
    }

    public init(base: URL, send: @escaping HTTPSend = SafetyAPI.urlSession) {
        self.base = base
        self.send = send
    }

    private func request(_ path: String, query: [URLQueryItem] = [], method: String = "GET", token: String? = nil, body: Data? = nil) -> URLRequest {
        var url = base.appendingPathComponent(path)
        if !query.isEmpty { url.append(queryItems: query) }
        var r = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 12)
        r.httpMethod = method
        r.setValue("watch", forHTTPHeaderField: "x-aeroscope-client")
        if let token { r.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization") }
        if let body {
            r.httpBody = body
            r.setValue("application/json", forHTTPHeaderField: "Content-Type")
        }
        return r
    }

    /// The cold where you are: the point is rounded to about 100 m before it leaves the watch.
    public func winter(at point: GeoPoint, fixture: String? = nil) async throws -> WinterAnswer {
        let r3 = { (v: Double) in String(format: "%.3f", (v * 1000).rounded() / 1000) }
        var query = [URLQueryItem(name: "at", value: "\(r3(point.lat)),\(r3(point.lon))")]
        if let fixture { query.append(URLQueryItem(name: "fixture", value: fixture)) }
        let (data, status) = try await send(request("v1/winter", query: query))
        guard status == 200 else { throw SafetyError.server(status) }
        return try AeroscopeJSON.decoder().decode(WinterAnswer.self, from: data)
    }

    public func alert(_ body: CheckInAlertBody, token: String) async throws -> CheckInResult {
        let (data, status) = try await send(request("v1/checkin/alert", method: "POST", token: token, body: try AeroscopeJSON.encoder().encode(body)))
        switch status {
        case 200: return try JSONDecoder().decode(CheckInResult.self, from: data)
        case 429:
            let retry = (try? JSONSerialization.jsonObject(with: data) as? [String: Any])?["retryAfterS"] as? Int ?? 600
            throw SafetyError.rateLimited(retryAfter: retry)
        case 503: throw SafetyError.notConfigured
        default: throw SafetyError.server(status)
        }
    }

    public func contacts(token: String) async throws -> [ContactSummary] {
        struct List: Decodable { let contacts: [ContactSummary] }
        let (data, status) = try await send(request("v1/contacts", token: token))
        guard status == 200 else { throw SafetyError.server(status) }
        return try JSONDecoder().decode(List.self, from: data).contacts
    }
}
