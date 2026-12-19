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
                    sent(count: count)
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
                    .accessibilityLabel("\(left) seconds until your contacts are alerted")
                    .onChange(of: left) { _, value in
                        if value > 0, value % 10 == 0 { WKInterfaceDevice.current().play(.notification) }
                        if value == 0 { Task { await model.safetyTick() } }
                    }
            }
            Text("Then your contacts get an alert.").font(.caption2).foregroundStyle(.secondary)
            Button { model.imOK() } label: { Label("I'm OK", systemImage: "checkmark").frame(maxWidth: .infinity) }
                .buttonStyle(.borderedProminent).tint(.green)
            Button(role: .destructive) { Task { await model.sendHelp() } } label: { Label("Get help", systemImage: "exclamationmark.bubble").frame(maxWidth: .infinity) }
        }
    }

    @ViewBuilder private func sent(count: Int) -> some View {
        if model.checkInRateLimited {
            Text("An alert was just sent").font(.headline)
        } else if model.checkInNoContacts {
            Image(systemName: "person.crop.circle.badge.exclamationmark").font(.title2).foregroundStyle(.orange)
            Text("No confirmed contacts").font(.headline)
            Text("Add them on your phone: Me → Emergency contacts.").font(.caption2).multilineTextAlignment(.center)
        } else {
            Image(systemName: "checkmark.circle.fill").font(.title2).foregroundStyle(.green)
            Text(count == 1 ? "1 contact alerted" : "\(count) contacts alerted").font(.headline)
            Text("They got the time and your last location.").font(.caption2).multilineTextAlignment(.center)
        }
        helplines
        Button("Done") { model.dismissCheckIn() }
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
