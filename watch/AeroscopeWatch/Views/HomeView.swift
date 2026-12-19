import AeroscopeKit
import SwiftUI

struct HomeView: View {
    @Environment(AeroscopeModel.self) private var model
    let showTrip: () -> Void

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 7) {
                HStack {
                    Label("ClearAir", systemImage: "wind").font(.caption.bold()).foregroundStyle(.cyan)
                    if model.commute?.fixture != nil { Text("Test data").font(.caption2).foregroundStyle(.orange) }
                }
                if !model.isBackendConfigured {
                    Text("Set the ClearAir API in Local.xcconfig.").font(.footnote)
                } else if !model.isSignedIn && model.commute == nil {
                    AccountSection()
                } else if let answer = model.answer {
                    let card = answer.glance
                    Text(card.title).font(.headline).fixedSize(horizontal: false, vertical: true)
                    ForEach(card.actions, id: \.self) { action in
                        Text(action).font(.footnote)
                    }
                    Text(card.fog).font(.footnote).foregroundStyle(.cyan)
                    Text(card.source).font(.caption2).foregroundStyle(.secondary)
                    if let cold = answer.cold, cold.layers { Label(cold.text, systemImage: "snowflake").font(.footnote) }
                    ColdCard()
                    Button(model.trip == nil ? "Start Trip" : "View Trip") {
                        if model.trip == nil { model.startCommute() }
                        showTrip()
                    }.buttonStyle(.borderedProminent)
                    Button("Refresh") { Task { await model.refreshCommute(); await model.refreshWinter() } }
                } else if model.commute == nil {
                    Text("Pair again from the trip card on your phone.").font(.footnote)
                    Button("Disconnect") { Task { await model.signOut() } }
                } else if model.answerFailed {
                    Text("Trip unavailable").font(.headline)
                    Button("Retry") { Task { await model.refreshCommute() } }
                } else {
                    ProgressView()
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 7)
        }
    }
}
