import Foundation

// MARK: - Server answers (text comes from the server, never from Swift)

/// The trip answer's cold block (lib/cold/trip.ts).
public struct TripColdInfo: Decodable, Sendable, Equatable {
    public let feelsLikeMinC: Double?
    public let feelsLikeMaxC: Double?
    public let coldMinutes: Int
    public let layers: Bool
    public let level: String
    public let text: String
}

public struct Bilingual: Decodable, Sendable, Equatable {
    public let en: String
    public let hi: String
}

/// GET /v1/winter?at=lat,lon (lib/cold/handler.ts).
public struct WinterAnswer: Decodable, Sendable {
    public struct District: Decodable, Sendable { public let id: String; public let name: String }
    public struct Cold: Decodable, Sendable {
        public let level: String
        public let nowC: Double?
        public let feelsLikeC: Double?
        public let minTonightC: Double?
        public let layers: Bool
        public let issuedAt: Date
    }
    public struct Text: Decodable, Sendable {
        public let level: Bilingual
        public let layers: Bilingual?
        public let callFirst: Bilingual
        public let publicPlace: Bilingual
        public let source: Bilingual
    }
    public struct Shelter: Decodable, Sendable {
        public let code: String
        public let name: String
        public let distanceKm: Double
        public let lastNightText: Bilingual
    }
    public struct WarmPlace: Decodable, Sendable {
        public let kind: String
        public let name: String
        public let distanceKm: Double
    }
    public struct Helpline: Decodable, Sendable {
        public let id: String
        public let name: String
        public let phone: String?
    }
    public struct TestLabel: Decodable, Sendable { public let fixture: String; public let label: String }

    public let version: Int
    public let generatedAt: Date
    public let district: District
    public let cold: Cold?
    public let text: Text
    public let shelters: [Shelter]
    public let warmPlaces: [WarmPlace]
    public let helplines: [Helpline]
    public let test: TestLabel?

    /// Cold enough for layers, a nudge and check-ins.
    public var isCold: Bool { cold?.layers == true || ["cold", "cold-wave", "severe-cold-wave"].contains(cold?.level ?? "") }
}

// MARK: - Cold minutes and the warm-up nudge

/// Minutes outdoors in the cold on an active trip, and when to suggest warming up:
/// after 20 cold minutes, then at most every 30 minutes.
public struct ColdTracker: Codable, Sendable, Equatable {
    public static let firstNudgeAfter: TimeInterval = 20 * 60
    public static let nudgeGap: TimeInterval = 30 * 60
    public private(set) var coldSeconds: Double = 0
    /// Each tick's state applies until the next one (like trip exposure).
    private var coldSince: Date?
    private var lastNudge: Date?

    public init() {}

    public mutating func tick(at now: Date, active: Bool, cold: Bool) {
        if let since = coldSince { coldSeconds += max(0, now.timeIntervalSince(since)) }
        coldSince = active && cold ? now : nil
    }

    public mutating func nudgeDue(at now: Date) -> Bool {
        guard coldSeconds >= Self.firstNudgeAfter else { return false }
        if let last = lastNudge, now.timeIntervalSince(last) < Self.nudgeGap { return false }
        lastNudge = now
        return true
    }
}

// MARK: - Check-in

public enum CheckInReason: String, Codable, Sendable, Equatable {
    case noMovement = "no-movement"
    case fall
    case manual
}

/// Terminal failures are different from a network interruption that can be retried.
public enum AlertFailure: Equatable, Sendable {
    case noContacts, unavailable, rateLimited, signInRequired, undelivered
}

public enum CheckInState: Equatable, Sendable {
    case idle
    case asking(reason: CheckInReason, deadline: Date)
    case sending(reason: CheckInReason)
    case sent(at: Date, count: Int)
    case failed(reason: CheckInReason)
    case notSent(AlertFailure)
}

public enum CheckInEffect: Equatable, Sendable {
    case alert(CheckInReason)
}

/// "Are you OK?" during an active trip in the cold. One alert per episode;
/// I'm OK sends nothing and snoozes stillness checks for 20 minutes.
public struct CheckInMachine: Sendable, Equatable {
    public static let stillAfter: TimeInterval = 20 * 60
    public static let countdown: TimeInterval = 60
    public static let snooze: TimeInterval = 20 * 60

    public private(set) var state: CheckInState = .idle
    private var snoozedUntil: Date?
    /// After an alert, stillness doesn't ask again until the wearer moves.
    private var episodeStillSince: Date?

    public init() {}

    public mutating func update(at now: Date, tripActive: Bool, cold: Bool, lastMovedAt: Date?) -> CheckInEffect? {
        if !tripActive {
            if case .asking = state { state = .idle }
            return nil
        }
        switch state {
        case .asking(let reason, let deadline):
            guard now >= deadline else { return nil }
            state = .sending(reason: reason)
            episodeStillSince = lastMovedAt
            return .alert(reason)
        case .idle, .sent:
            guard cold, let moved = lastMovedAt, now.timeIntervalSince(moved) >= Self.stillAfter else { return nil }
            if let snoozed = snoozedUntil, now < snoozed { return nil }
            if let episode = episodeStillSince, episode == moved { return nil }
            state = .asking(reason: .noMovement, deadline: now.addingTimeInterval(Self.countdown))
            return nil
        case .sending, .failed, .notSent:
            return nil
        }
    }

    public mutating func fall(at now: Date) {
        if case .sending = state { return }
        state = .asking(reason: .fall, deadline: now.addingTimeInterval(Self.countdown))
    }

    public mutating func sendHelp() -> CheckInEffect {
        state = .sending(reason: .manual)
        return .alert(.manual)
    }

    public mutating func imOK(at now: Date) {
        state = .idle
        snoozedUntil = now.addingTimeInterval(Self.snooze)
    }

    public mutating func delivered(at now: Date, count: Int) { state = .sent(at: now, count: count) }
    public mutating func rejected(_ failure: AlertFailure) { state = .notSent(failure) }
    public mutating func failed(reason: CheckInReason) { state = .failed(reason: reason) }

    public mutating func retry() -> CheckInEffect? {
        guard case .failed(let reason) = state else { return nil }
        state = .sending(reason: reason)
        return .alert(reason)
    }

    public mutating func dismiss() { state = .idle }
}
