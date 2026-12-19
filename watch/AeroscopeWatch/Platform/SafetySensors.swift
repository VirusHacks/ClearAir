import AeroscopeKit
import CoreMotion
import HealthKit

/// Movement for the stillness check: walking, running, cycling or riding counts as moving.
/// Without motion permission the check falls back to location changes.
@MainActor
final class MotionAdapter {
    private let manager = CMMotionActivityManager()

    func start(_ model: AeroscopeModel) {
        guard CMMotionActivityManager.isActivityAvailable() else { return }
        manager.startActivityUpdates(to: .main) { [weak model] activity in
            guard let activity else { return }
            let moving = activity.walking || activity.running || activity.cycling || activity.automotive
            MainActor.assumeIsolated { model?.motionChanged(moving: moving) }
        }
    }

    func stop() { manager.stopActivityUpdates() }
}

/// The latest heart rate from the last 10 minutes, when HealthKit allows reading it.
/// Context for an alert only: never a trigger, never a medical judgement.
@MainActor @Observable
final class HeartRateAdapter {
    static let optInKey = "clearair.heartRateInAlerts"
    @ObservationIgnored private let store = HKHealthStore()
    @ObservationIgnored private let type = HKQuantityType(.heartRate)

    func requestAccess() async {
        guard HKHealthStore.isHealthDataAvailable() else { return }
        try? await store.requestAuthorization(toShare: [], read: [type])
    }

    func latest() async -> Double? {
        guard HKHealthStore.isHealthDataAvailable() else { return nil }
        let since = HKQuery.predicateForSamples(withStart: Date().addingTimeInterval(-600), end: nil)
        let descriptor = HKSampleQueryDescriptor(predicates: [.quantitySample(type: type, predicate: since)],
                                                 sortDescriptors: [SortDescriptor(\.endDate, order: .reverse)], limit: 1)
        guard let sample = try? await descriptor.result(for: store).first else { return nil }
        return sample.quantity.doubleValue(for: HKUnit.count().unitDivided(by: .minute()))
    }
}

/// Apple's fall detection, only when the Info.plist flag is on (after Apple grants the entitlement).
@MainActor
final class FallAdapter: NSObject, CMFallDetectionDelegate {
    private weak var model: AeroscopeModel?
    private var manager: CMFallDetectionManager?

    static var enabled: Bool { Bundle.main.object(forInfoDictionaryKey: "ClearAirFallDetection") as? Bool == true }

    func start(_ model: AeroscopeModel) {
        guard Self.enabled, CMFallDetectionManager.isAvailable else { return }
        self.model = model
        let manager = CMFallDetectionManager()
        manager.delegate = self
        manager.requestAuthorization { _ in }
        self.manager = manager
    }

    nonisolated func fallDetectionManager(_ manager: CMFallDetectionManager, didDetect event: CMFallDetectionEvent, completionHandler handler: @escaping () -> Void) {
        // Acknowledge at once; the check-in itself runs on the main actor.
        handler()
        Task { @MainActor in self.model?.fallDetected() }
    }
}
