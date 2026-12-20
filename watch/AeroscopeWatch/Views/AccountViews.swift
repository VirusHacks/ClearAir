import AeroscopeKit
import SwiftUI

struct AccountSection: View {
    @Environment(AeroscopeModel.self) private var model
    @Environment(LeaveReminder.self) private var reminder
    @State private var confirm: Confirm?
    private enum Confirm: Identifiable { case disconnect, replace; var id: Self { self } }

    var body: some View {
        if let commute = model.commute {
            VStack(alignment: .leading, spacing: 6) {
                Text("Paired trip").font(.caption2).foregroundStyle(.secondary)
                Text(commute.purpose == "school" ? "School run · \(modeName(commute.mode))" : modeName(commute.mode)).font(.footnote)
                Text("To change it, plan the new trip on your phone, then replace it here.").font(.caption2).foregroundStyle(.secondary)
                Button("Replace trip") { confirm = .replace }.disabled(model.trip != nil)
                disconnect
            }
            .confirmationDialog(confirm == .replace ? "Remove this trip and pair again?" : "Disconnect this watch?",
                                isPresented: Binding(get: { confirm != nil }, set: { if !$0 { confirm = nil } }),
                                titleVisibility: .visible) {
                Button(confirm == .replace ? "Replace" : "Disconnect", role: .destructive) {
                    let replace = confirm == .replace
                    Task {
                        reminder.disable()
                        await model.signOut()
                        if replace { model.beginPairing() }
                    }
                }
            } message: {
                Text("This removes the trip, its reminders and trip history from this watch.")
            }
        } else {
            pairing
        }
    }

    private func modeName(_ mode: String) -> String {
        ["walk": "Walk", "metro": "Metro", "bus": "Bus", "auto": "Auto", "twowheeler": "Two-wheeler", "car": "Car"][mode] ?? mode
    }

    private var disconnect: some View {
        Button("Disconnect", role: .destructive) { confirm = .disconnect }
            .disabled(model.trip != nil)
    }

    @ViewBuilder private var pairing: some View {
        switch model.authState {
        case .signedIn:
            Button("Disconnect", role: .destructive) { Task { reminder.disable(); await model.signOut() } }
                .disabled(model.trip != nil)
        case .pairing(let code, let expiration):
            Text("Pairing code").font(.caption2).foregroundStyle(.secondary)
            Text(code).font(.system(.title2, design: .monospaced).bold()).tracking(2)
                .minimumScaleFactor(0.65).accessibilityLabel(code.map(String.init).joined(separator: " "))
            Text("Plan a trip in ClearAir on your phone. Open Settings → Connect your watch and enter this code.").font(.caption2)
            Text(expiration, style: .timer).font(.caption2).foregroundStyle(.secondary)
            Button("Cancel") { model.cancelPairing() }
        case .signingIn:
            ProgressView()
        case .signedOut, .expired, .failed:
            if case .failed(let message) = model.authState {
                Text(message).font(.caption2).foregroundStyle(.orange)
            }
            Button("Pair watch") { model.beginPairing() }.disabled(!model.isBackendConfigured)
        }
    }
}
