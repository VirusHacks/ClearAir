import AeroscopeKit
import SwiftUI

struct AccountSection: View {
    @Environment(AeroscopeModel.self) private var model
    var body: some View {
        if model.commute != nil {
            disconnect
        } else {
            pairing
        }
    }

    private var disconnect: some View {
        Button("Disconnect", role: .destructive) { Task { await model.signOut() } }
            .disabled(model.trip != nil)
    }

    @ViewBuilder private var pairing: some View {
        switch model.authState {
        case .signedIn:
            disconnect
        case .pairing(let code, let expiration):
            Text("Pairing code").font(.caption2).foregroundStyle(.secondary)
            Text(code).font(.system(.title2, design: .monospaced).bold()).tracking(2)
                .minimumScaleFactor(0.65).accessibilityLabel(code.map(String.init).joined(separator: " "))
            Text("On your trip card, tap the watch and enter this code.").font(.caption2)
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
