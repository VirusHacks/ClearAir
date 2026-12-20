import SwiftUI

/// The web planner shares only the trip selected by the user.
struct CompanionRootView: View {
    var body: some View {
        NavigationStack {
            List {
                Section("Connect your watch") {
                    Label("Open ClearAir on your Apple Watch.", systemImage: "applewatch")
                    Label("Plan a trip in the ClearAir web app. Open Settings → Connect your watch.", systemImage: "map")
                    Label("Enter the code shown on your watch and approve your trip.", systemImage: "checkmark.circle")
                }
            }
            .navigationTitle("ClearAir")
        }
    }
}
