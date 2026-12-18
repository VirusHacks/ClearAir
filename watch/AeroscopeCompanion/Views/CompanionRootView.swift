import SwiftUI

/// Pairing belongs to the trip card so that only the user-selected plan is shared.
struct CompanionRootView: View {
    var body: some View {
        NavigationStack {
            List {
                Section("Connect your watch") {
                    Label("Open ClearAir on your Apple Watch.", systemImage: "applewatch")
                    Label("Select your trip in the ClearAir web app and tap the watch icon.", systemImage: "map")
                    Label("Enter the code shown on your watch and approve your trip.", systemImage: "checkmark.circle")
                }
            }
            .navigationTitle("ClearAir")
        }
    }
}
