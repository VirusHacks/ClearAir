import Foundation

/// Ask ClearAir on the watch. The location is the watch's own latest fix, kept
/// in memory; without one the question goes without a location (never the
/// trip's saved pins, which may be far from where the wearer is now).
extension AeroscopeModel {
    public var askAPI: AskAPI? { backendSettings.url.map { AskAPI(base: $0, send: deps.safetyHTTP) } }

    /// Asks for a fresh fix when allowed, so "a shelter near me" can use it.
    public func prepareAsk() {
        if locationAuthorization.isAuthorized { deps.location.requestFix() }
    }

    public func ask(_ question: String) async throws -> AskReply {
        guard let api = askAPI else { throw AskError.unavailable("Set the ClearAir API in Local.xcconfig.") }
        return try await api.ask(question, near: safetyFix?.point)
    }
}
