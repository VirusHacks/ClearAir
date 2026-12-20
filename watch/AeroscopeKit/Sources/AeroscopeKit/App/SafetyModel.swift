import Foundation

/// Winter safety on the watch: the cold where you are, cold minutes and the
/// warm-up nudge on a trip, and the "Are you OK?" check-in. The location fix is
/// kept in memory only; it leaves the watch rounded for /v1/winter and in full
/// only inside a check-in alert.
extension AeroscopeModel {
    /// Moving at least this far counts as movement for the stillness check.
    static let movedMetres = 25.0

    var safetyAPI: SafetyAPI? { backendSettings.url.map { SafetyAPI(base: $0, send: deps.safetyHTTP) } }

    /// Cold enough to track cold minutes and to ask: the trip's forecast first, then the district's.
    public var isColdNow: Bool { answer?.cold?.layers ?? winter?.isCold ?? false }

    func noteFix(_ fix: LocationFix) {
        safetyFix = fix
        if let anchor = movedAnchor {
            let metres = hypot((fix.point.lat - anchor.lat) * 111_200, (fix.point.lon - anchor.lon) * 97_600)
            guard metres >= Self.movedMetres else { return }
        }
        movedAnchor = fix.point
        lastMovedAt = fix.at
    }

    /// From the platform's motion sensor: walking or travelling counts as movement.
    public func motionChanged(moving: Bool) {
        if moving { lastMovedAt = now }
    }

    func startSafety() {
        coldTracker = ColdTracker()
        checkIn = CheckInMachine()
        showColdNudge = false
        lastMovedAt = now
        coldTracker.tick(at: now, active: true, cold: isColdNow)
    }

    public func refreshWinter() async {
        guard let plan = commute, let api = safetyAPI,
              let point = safetyFix?.point ?? Self.point(plan.from) else { return }
        let fresh = try? await api.winter(at: point, fixture: plan.fixture)
        guard commute == plan, !Task.isCancelled else { return }
        winter = fresh
    }

    static func point(_ raw: String) -> GeoPoint? {
        let parts = raw.split(separator: ",").compactMap { Double($0) }
        return parts.count == 2 ? GeoPoint(lat: parts[0], lon: parts[1]) : nil
    }

    /// Called every minute and on location updates while the app runs.
    public func safetyTick() async {
        let active = trip?.phase == .active
        let cold = isColdNow
        coldTracker.tick(at: now, active: active, cold: cold)
        if active, var current = trip {
            current.exposure.coldSeconds = coldTracker.coldSeconds
            trip = current
            saveTrip()
            if coldTracker.nudgeDue(at: now) {
                showColdNudge = true
                deps.haptics.play(.alert)
            }
        }
        if case .failed = checkIn.state, let effect = checkIn.retry() {
            await perform(effect)
            return
        }
        let before = checkIn.state
        if let effect = checkIn.update(at: now, tripActive: active && checkInEnabled, cold: cold, lastMovedAt: lastMovedAt) {
            await perform(effect)
        } else if case .asking = checkIn.state, before != checkIn.state {
            deps.haptics.play(.alert)
            // A fresh fix arrives within the 60-second countdown, so the alert can say where.
            if locationAuthorization.isAuthorized { deps.location.requestFix() }
        }
    }

    public func sendHelp() async { await perform(checkIn.sendHelp()) }
    public func imOK() { checkIn.imOK(at: now) }
    public func dismissCheckIn() { checkIn.dismiss() }
    public func dismissNudge() { showColdNudge = false }

    /// A possible fall during an active trip (only when Apple's fall-detection permission is granted).
    public func fallDetected() {
        guard trip?.phase == .active else { return }
        checkIn.fall(at: now)
        deps.haptics.play(.alert)
        if locationAuthorization.isAuthorized { deps.location.requestFix() }
    }

    private func perform(_ effect: CheckInEffect) async {
        guard case .alert(let reason) = effect else { return }
        guard let api = safetyAPI else { rejectAlert(.unavailable); return }
        let token: String
        do { token = try await tokens.accessToken() }
        catch AuthError.signInRequired { rejectAlert(.signInRequired); return }
        catch { checkIn.failed(reason: reason); return }
        guard checkIn.state == .sending(reason: reason) else { return }
        let fix = safetyFix
        let body = CheckInAlertBody(
            // Empty when unnamed: the server words it ("A ClearAir user").
            wearer: wearerName,
            reason: reason,
            at: now,
            location: fix.map { .init(lat: $0.point.lat, lon: $0.point.lon, accuracyM: $0.accuracyMeters) },
            feelsLikeC: winter?.cold?.feelsLikeC ?? answer?.cold?.feelsLikeMinC,
            heartRateBpm: await deps.heartRate?()
        )
        do {
            guard checkIn.state == .sending(reason: reason) else { return }
            let result = try await api.alert(body, token: token)
            guard checkIn.state == .sending(reason: reason) else { return }
            guard result.sent > 0 else {
                rejectAlert(result.contacts == 0 ? .noContacts : .undelivered)
                return
            }
            checkIn.delivered(at: now, count: result.sent)
            deps.haptics.play(.success)
        } catch SafetyError.rateLimited {
            rejectAlert(.rateLimited)
        } catch SafetyError.notConfigured {
            rejectAlert(.unavailable)
        } catch SafetyError.server(401), SafetyError.server(403) {
            rejectAlert(.signInRequired)
        } catch SafetyError.server(let status) where (400..<500).contains(status) {
            rejectAlert(.undelivered)
        } catch {
            guard checkIn.state == .sending(reason: reason) else { return }
            checkIn.failed(reason: reason)
            deps.haptics.play(.failure)
        }
    }

    private func rejectAlert(_ failure: AlertFailure) {
        guard case .sending = checkIn.state else { return }
        checkIn.rejected(failure)
        deps.haptics.play(.failure)
    }

    public func refreshContacts() async {
        guard let api = safetyAPI, let token = try? await tokens.accessToken() else { return }
        if let list = try? await api.contacts(token: token) { confirmedContacts = list.filter { $0.status == "confirmed" }.count }
    }
}

#if DEBUG
extension AeroscopeModel {
    /// Simulator capture only: pretend the wearer has been still for 20 minutes in the cold.
    public func debugAskForCheckIn() async {
        lastMovedAt = now.addingTimeInterval(-CheckInMachine.stillAfter)
        await safetyTick()
    }
    /// Simulator capture only: the warm-up nudge without waiting 20 cold minutes.
    public func debugShowNudge() { showColdNudge = true }
}
#endif
