import AeroscopeKit
import SwiftUI
import WatchKit

@main
struct AeroscopeWatchApp: App {
    @State private var services = WatchServices()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(services.model)
                .environment(services.reminder)
                .tint(.cyan)
                .onAppear { services.scheduleNextRefresh() }
        }
        .backgroundTask(.appRefresh(WatchServices.refreshTaskIdentifier)) {
            await services.model.refreshCommute()
            await services.reminder.update(services.model.answer)
            await services.scheduleNextRefresh()
        }
    }
}

@MainActor
final class WatchServices {
    static let refreshTaskIdentifier = "app.clearair.watch.refresh"
    let model: AeroscopeModel
    let reminder = LeaveReminder()
    private let notifications = UserNotificationsBridge()
    private let motion = MotionAdapter()
    private let heartRate = HeartRateAdapter()
    private let falls = FallAdapter()

    init() {
        notifications.install()
        guard let dataset = try? CityDataset.bundled() else {
            preconditionFailure("Missing Delhi dataset")
        }
        let url = Bundle.main.object(forInfoDictionaryKey: "AeroscopeAPIBaseURL") as? String
        model = AeroscopeModel(dependencies: .init(
            store: .applicationSupport(folder: "ClearAir"), keychain: KeychainStore(),
            location: CoreLocationProvider(), notifier: notifications, haptics: WatchHaptics(),
            connectivity: nil, dataset: dataset, defaultBaseURL: url,
            deviceId: "watch", bundleId: Bundle.main.bundleIdentifier ?? "app.clearair.companion.watchkitapp",
            heartRate: { [heartRate] in await heartRate.latest() }
        ), plannerOnly: true)
        motion.start(model)
        falls.start(model)
        Task { [heartRate] in await heartRate.requestAccess() }
    }

    func scheduleNextRefresh() {
        WKApplication.shared().scheduleBackgroundRefresh(
            withPreferredDate: Date(timeIntervalSinceNow: model.trip?.phase == .active ? 900 : 1800),
            userInfo: Self.refreshTaskIdentifier as NSString
        ) { _ in }
    }
}
