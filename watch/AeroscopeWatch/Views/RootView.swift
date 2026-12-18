import AeroscopeKit
import SwiftUI

struct RootView: View {
    enum Page: Hashable { case home, trip, settings }
    @Environment(AeroscopeModel.self) private var model
    @Environment(LeaveReminder.self) private var reminder
    @Environment(\.scenePhase) private var scenePhase
    @State private var page: Page = .home

    var body: some View {
        NavigationStack {
            TabView(selection: $page) {
                HomeView(showTrip: { page = .trip }).tag(Page.home)
                TripView().tag(Page.trip)
                SettingsView().tag(Page.settings)
            }
            .tabViewStyle(.verticalPage)
        }
        .task {
            await model.prepareCommute()
            if model.commute == nil {
                reminder.disable()
                if case .signedOut = model.authState, model.isBackendConfigured { model.beginPairing() }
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
