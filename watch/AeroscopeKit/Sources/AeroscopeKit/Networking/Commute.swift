import Foundation

/// Only manual, rounded planner pins arrive through an approved pairing.
public struct SavedCommute: Codable, Hashable, Sendable {
    public let from: String
    public let to: String
    public let mode: String
    public let leave: Date?
    public let purpose: String?
    public let fixture: String?

    public func request(base: URL, now: Date) throws -> URLRequest {
        var url = base.appendingPathComponent("v1/trip")
        var query = [URLQueryItem(name: "from", value: from), URLQueryItem(name: "to", value: to),
                     URLQueryItem(name: "mode", value: mode)]
        if let leave {
            var calendar = Calendar(identifier: .gregorian)
            calendar.timeZone = TimeZone(secondsFromGMT: 19800)!
            let clock = calendar.dateComponents([.hour, .minute], from: leave)
            if let next = leave > now ? leave : calendar.nextDate(after: now, matching: clock, matchingPolicy: .nextTime) {
                query.append(URLQueryItem(name: "leave", value: AeroscopeJSON.formatDate(next)))
            }
        }
        if let purpose { query.append(URLQueryItem(name: "purpose", value: purpose)) }
        if let fixture { query.append(URLQueryItem(name: "fixture", value: fixture)) }
        url.append(queryItems: query)
        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 12)
        request.setValue("watch", forHTTPHeaderField: "x-aeroscope-client")
        return request
    }

    public func answer(base: URL, now: Date) async throws -> CommuteAnswer {
        let session = URLSession(configuration: .ephemeral)
        defer { session.finishTasksAndInvalidate() }
        let (data, response) = try await session.data(for: request(base: base, now: now))
        guard (response as? HTTPURLResponse)?.statusCode == 200 else { throw URLError(.badServerResponse) }
        let answer = try AeroscopeJSON.decoder().decode(CommuteAnswer.self, from: data)
        guard answer.version == 1 else { throw URLError(.cannotDecodeContentData) }
        return answer
    }
}

public struct CommuteAnswer: Decodable, Sendable {
    public struct Glance: Decodable, Sendable {
        public let title: String
        public let actions: [String]
        public let fog: String
        public let source: String
        public var lines: [String] { [title] + actions + [fog] }
        public var reminder: String { ([title] + actions.prefix(1)).joined(separator: " · ") }
    }
    public struct Sample: Decodable, Sendable {
        public let lat: Double
        public let lon: Double
        public let aqi: Int?
    }
    public let version: Int
    public let generatedAt: Date
    public let glance: Glance
    public let samples: [Sample]
    /// The cold on the trip (district forecast). Absent from older servers.
    public let cold: TripColdInfo?

    /// Nearest planner sample in the Delhi pilot. The fix is never retained.
    public func nearest(_ point: GeoPoint) -> Int? {
        var best: Int?
        var limit = 500.0
        for (index, sample) in samples.enumerated() {
            let metres = hypot((sample.lat - point.lat) * 111_200, (sample.lon - point.lon) * 97_600)
            if metres <= limit { limit = metres; best = index }
        }
        return best
    }
}
