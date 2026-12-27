import AeroscopeKit
import SwiftUI

struct RootView: View {
    enum Page: Hashable { case home, trip, settings }
    @Environment(AeroscopeModel.self) private var model
    @Environment(LeaveReminder.self) private var reminder
    @Environment(\.scenePhase) private var scenePhase
    @State private var page: Page = .home
    /// Debug capture only: `-ClearAirAsk "question"` opens Ask and sends it.
    @State private var debugAsk = false

    var body: some View {
        NavigationStack {
            TabView(selection: $page) {
                HomeView(showTrip: { page = .trip }).tag(Page.home)
                TripView().tag(Page.trip)
                SettingsView().tag(Page.settings)
            }
            .tabViewStyle(.verticalPage)
            .navigationDestination(isPresented: $debugAsk) { AskView() }
        }
        // Closing the question with ✕ is an answer: the wearer is responsive, so it counts as I'm OK.
        .fullScreenCover(isPresented: Binding(get: { model.checkIn.state != .idle }, set: { shown in
            guard !shown else { return }
            if case .asking = model.checkIn.state { model.imOK() } else { model.dismissCheckIn() }
        })) {
            CheckInView()
        }
        .task {
            await model.prepareCommute()
            if model.commute == nil {
                reminder.disable()
                if case .signedOut = model.authState, model.isBackendConfigured { model.beginPairing() }
            }
            #if DEBUG
            debugAsk = ProcessInfo.processInfo.arguments.contains("-ClearAirAsk")
            await DebugLaunch.apply(model, page: { page = $0 })
            #endif
        }
        // Check-ins and cold minutes: every 30 s, every 2 s while asking "Are you OK?".
        .task {
            while !Task.isCancelled {
                await model.safetyTick()
                let asking = if case .asking = model.checkIn.state { true } else { false }
                do { try await Task.sleep(for: .seconds(asking ? 2 : 30)) } catch { return }
            }
        }
        .task(id: scenePhase) {
            guard scenePhase == .active else { return }
            while !Task.isCancelled {
                if model.now.timeIntervalSince(model.answer?.generatedAt ?? .distantPast) > 300 {
                    await model.refreshCommute()
                }
                do { try await Task.sleep(for: .seconds(60)) } catch { return }
            }
        }
        .task(id: model.answer?.generatedAt) {
            await reminder.update(model.answer)
        }
        .onChange(of: model.commute != nil) { _, paired in
            page = .home
            if !paired { reminder.disable() }
        }
    }
}

#if DEBUG
/// Simulator capture only: `-ClearAirPage home|trip|settings`, `-ClearAirCheckIn still|manual|ok`.
enum DebugLaunch {
    @MainActor static func apply(_ model: AeroscopeModel, page: (RootView.Page) -> Void) async {
        let args = ProcessInfo.processInfo.arguments
        func value(_ key: String) -> String? { args.firstIndex(of: key).flatMap { args.indices.contains($0 + 1) ? args[$0 + 1] : nil } }
        if let p = value("-ClearAirPage") { page(p == "trip" ? .trip : p == "settings" ? .settings : .home) }
        if args.contains("-ClearAirNudge"), model.answer != nil {
            if model.trip == nil { model.startCommute() }
            model.debugShowNudge()
        }
        guard let mode = value("-ClearAirCheckIn"), model.answer != nil else { return }
        if model.trip == nil { model.startCommute() }
        switch mode {
        case "manual": await model.sendHelp()
        case "ok":
            // Answers through the same call as the I'm OK button, a few seconds into the countdown.
            await model.debugAskForCheckIn()
            try? await Task.sleep(for: .seconds(4))
            model.imOK()
        default: await model.debugAskForCheckIn()
        }
    }
}
#endif
