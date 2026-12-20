import AeroscopeKit
import SwiftUI
import WatchKit

/// "Are you OK?" during a cold trip. One big answer each way; after an alert,
/// what happened and the helplines. Facts only, no medical words.
struct CheckInView: View {
    @Environment(AeroscopeModel.self) private var model

    var body: some View {
        ScrollView {
            VStack(spacing: 10) {
                switch model.checkIn.state {
                case .asking(let reason, let deadline):
                    asking(reason: reason, deadline: deadline)
                case .sending:
                    ProgressView()
                    Text("Alerting your contacts…").font(.headline)
                case .sent(_, let count):
                    Image(systemName: "checkmark.circle.fill").font(.title2).foregroundStyle(.green)
                    Text(count == 1 ? "Alert sent to 1 contact" : "Alert sent to \(count) contacts").font(.headline)
                    helplines
                    Button("Done") { model.dismissCheckIn() }
                case .notSent(let failure):
                    Image(systemName: "exclamationmark.triangle.fill").font(.title2).foregroundStyle(.orange)
                    Text("Alert not sent").font(.headline)
                    Text(explanation(failure)).font(.footnote).multilineTextAlignment(.center)
                    helplines
                    Button("Done") { model.dismissCheckIn() }
                case .failed:
                    Image(systemName: "wifi.exclamationmark").font(.title2).foregroundStyle(.orange)
                    Text("Not sent yet").font(.headline)
                    Text("ClearAir will keep trying when the watch is online.").font(.footnote).multilineTextAlignment(.center)
                    helplines
                    Button("Try again") { Task { await model.safetyTick() } }
                case .idle:
                    EmptyView()
                }
            }
            .frame(maxWidth: .infinity)
            .padding(.horizontal, 4)
        }
    }

    private func asking(reason: CheckInReason, deadline: Date) -> some View {
        VStack(spacing: 8) {
            Text("Are you OK?").font(.title3.bold())
            Text(reason == .fall ? "It looks like you may have fallen." : "You haven't moved for a while in the cold.")
                .font(.footnote).multilineTextAlignment(.center)
            TimelineView(.periodic(from: .now, by: 1)) { context in
                let left = max(0, Int(deadline.timeIntervalSince(context.date).rounded(.up)))
                Text("\(left)")
                    .font(.system(size: 40, weight: .bold, design: .rounded)).monospacedDigit()
                    .accessibilityLabel("\(left) seconds until ClearAir tries to send an alert")
                    .onChange(of: left) { _, value in
                        if value > 0, value % 10 == 0 { WKInterfaceDevice.current().play(.notification) }
                        if value == 0 { Task { await model.safetyTick() } }
                    }
            }
            Text("Then ClearAir tries to alert your contacts.").font(.caption2).foregroundStyle(.secondary)
            Button { model.imOK() } label: { Label("I'm OK", systemImage: "checkmark").frame(maxWidth: .infinity) }
                .buttonStyle(.borderedProminent).tint(.green)
            Button(role: .destructive) { Task { await model.sendHelp() } } label: { Label("Get help", systemImage: "exclamationmark.bubble").frame(maxWidth: .infinity) }
        }
    }

    private func explanation(_ failure: AlertFailure) -> String {
        switch failure {
        case .rateLimited: "The alert limit has been reached. Use the call buttons below."
        case .noContacts: "No confirmed contacts. Add one on your phone in Settings → Emergency contacts."
        case .unavailable: "The alert service is unavailable. Use the call buttons below."
        case .signInRequired: "Pair your watch again to send alerts. You can still call for help."
        case .undelivered: "No contact could be reached. Use the call buttons below."
        }
    }

    private var helplines: some View {
        VStack(spacing: 6) {
            Link(destination: URL(string: "tel:14461")!) { Label("Call 14461", systemImage: "phone.fill").frame(maxWidth: .infinity) }
                .buttonStyle(.bordered)
            Text("Delhi night shelters, 24×7").font(.caption2).foregroundStyle(.secondary)
            Link(destination: URL(string: "tel:112")!) { Label("Call 112", systemImage: "phone.fill").frame(maxWidth: .infinity) }
                .buttonStyle(.bordered).tint(.red)
        }
    }
}

/// The cold where you are, in the server's own words.
struct ColdCard: View {
    @Environment(AeroscopeModel.self) private var model

    var body: some View {
        if let winter = model.winter {
            VStack(alignment: .leading, spacing: 4) {
                Label(winter.text.level.en, systemImage: "snowflake").font(.footnote.bold())
                if let cold = winter.cold {
                    HStack {
                        if let f = cold.feelsLikeC { Text("Feels \(Int(f.rounded()))°").font(.title3.bold()).monospacedDigit() }
                        Spacer()
                        if let m = cold.minTonightC { Text("Tonight \(Int(m.rounded()))°").font(.footnote).monospacedDigit() }
                    }
                }
                if let layers = winter.text.layers { Text(layers.en).font(.caption2) }
                if let place = winter.warmPlaces.first {
                    Label("\(place.name) · \(Formatting.km(place.distanceKm))", systemImage: "building.2").font(.caption2)
                }
                if let shelter = winter.shelters.first {
                    Label("\(shelter.name) · \(Formatting.km(shelter.distanceKm))", systemImage: "bed.double").font(.caption2).lineLimit(2)
                }
                Text(winter.test != nil ? "Test data" : winter.text.source.en).font(.caption2).foregroundStyle(.secondary)
            }
            .padding(8)
            .background(Color.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 10))
            .accessibilityElement(children: .combine)
        }
    }
}
