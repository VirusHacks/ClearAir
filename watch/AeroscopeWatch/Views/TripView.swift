import AeroscopeKit
import SwiftUI

/// Screen 2 — the active trip: elapsed time, current zone, exposure and controls.
struct TripView: View {
    @Environment(AeroscopeModel.self) private var model
    @State private var confirmingEnd = false

    var body: some View {
        ScrollView {
            if let trip = model.trip, trip.isOngoing {
                ActiveTripContent(trip: trip, confirmingEnd: $confirmingEnd)
            } else {
                idleContent
            }
        }
        .contentMargins(.horizontal, 6, for: .scrollContent)
        .navigationTitle("Trip")
        .confirmationDialog("End this trip?", isPresented: $confirmingEnd, titleVisibility: .visible) {
            Button("End Trip", role: .destructive) { Task { await model.endTrip() } }
        }
    }

    private var idleContent: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("No active trip").font(.headline)
            Button { model.startCommute() } label: {
                Label("Start Trip", systemImage: "play.fill").frame(maxWidth: .infinity)
            }
            .disabled(model.answer == nil)
            .buttonStyle(.borderedProminent)
            if let last = model.recentTrips.first {
                LastTripCard(trip: last)
            }
            NavigationLink { WeeklySummaryView() } label: {
                Label("This week", systemImage: "calendar").frame(maxWidth: .infinity, alignment: .leading)
            }
        }
    }
}

private struct ActiveTripContent: View {
    let trip: Trip
    @Binding var confirmingEnd: Bool

    @Environment(AeroscopeModel.self) private var model
    @Environment(\.isLuminanceReduced) private var isLuminanceReduced
    @State private var confirmingHelp = false

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text(trip.phase == .paused ? "PAUSED" : "ACTIVE")
                    .font(.system(.caption2, design: .rounded).weight(.heavy))
                    .foregroundStyle(trip.phase == .paused ? .yellow : .green)
                if trip.source == .demo { DataStatusBadge(.demo) }
                Spacer()
                Image(systemName: trip.mode.symbolName).foregroundStyle(.secondary)
            }
            // Seconds only when the screen is fully on; minutes in always-on mode.
            TimelineView(.periodic(from: .now, by: isLuminanceReduced ? 60 : 1)) { context in
                Text(Formatting.duration(trip.activeDuration(at: context.date), short: isLuminanceReduced))
                    .font(.system(size: 34, weight: .semibold, design: .rounded))
                    .monospacedDigit()
                    .accessibilityLabel("Elapsed \(Formatting.duration(trip.activeDuration(at: context.date), short: true))")
            }

            if let sample = trip.lastSample {
                HStack {
                    VStack(alignment: .leading, spacing: 0) {
                        Text("Nearest").font(.caption2).foregroundStyle(.secondary)
                        Text(sample.zoneName).font(.footnote.weight(.semibold)).lineLimit(2)
                    }
                    Spacer()
                    AQIBadge(aqi: sample.aqi)
                }
            } else {
                Text(model.locationAuthorization == .denied ? "Location off" : "Waiting for a nearby reading…").font(.footnote).foregroundStyle(.secondary)
            }

            if let destination = trip.destinationName {
                MetricRow(title: "To", value: destination, systemImage: "flag.checkered")
                if let next = model.zoneName(trip.nextPlannedZoneId) {
                    MetricRow(title: "Next", value: next, systemImage: "arrow.forward")
                }
                if trip.hasArrived {
                    Label("Arrived", systemImage: "checkmark.seal.fill").font(.footnote).foregroundStyle(.green)
                }
            }

            if model.showColdNudge {
                VStack(alignment: .leading, spacing: 4) {
                    Label("Warm up nearby?", systemImage: "snowflake").font(.footnote.bold())
                    if let place = model.winter?.warmPlaces.first {
                        Text("\(place.name) · \(Formatting.km(place.distanceKm))").font(.caption2)
                    }
                    Button("OK") { model.dismissNudge() }.font(.footnote)
                }
                .padding(6)
                .background(Color.cyan.opacity(0.15), in: RoundedRectangle(cornerRadius: 8))
            }
            if let cold = trip.exposure.coldSeconds, cold >= 60 {
                MetricRow(title: "In the cold", value: Formatting.duration(cold, short: true), systemImage: "snowflake")
            }

            Divider()
            if let average = trip.exposure.averageAqi ?? trip.lastSample?.aqi {
                HStack {
                    Text("Avg exposure").font(.footnote).foregroundStyle(.secondary)
                    Spacer()
                    AQIBadge(aqi: average, compact: true)
                }
            }
            if trip.exposure.peakAqi > 0 {
                MetricRow(title: "Peak", value: "\(trip.exposure.peakAqi) · \(trip.exposure.peakZoneName ?? "")",
                          systemImage: "arrow.up.to.line")
            }
            if let answer = model.answer {
                Text(answer.glance.source).font(.caption2).foregroundStyle(.secondary)
            }
            controls
        }
    }

    @ViewBuilder
    private var controls: some View {
        if trip.phase == .active {
            Button { Task { await model.pauseTrip() } } label: {
                Label("Pause", systemImage: "pause.fill").frame(maxWidth: .infinity)
            }
            .buttonStyle(.bordered)
        } else {
            Button { Task { await model.resumeTrip() } } label: {
                Label("Resume", systemImage: "play.fill").frame(maxWidth: .infinity)
            }
            .buttonStyle(.borderedProminent)
            .tint(.green)
        }
        Button(role: .destructive) { confirmingEnd = true } label: {
            Label("End Trip", systemImage: "stop.fill").frame(maxWidth: .infinity)
        }
        Button(role: .destructive) { confirmingHelp = true } label: {
            Label("Send help", systemImage: "exclamationmark.bubble.fill").frame(maxWidth: .infinity)
        }
        .confirmationDialog("Alert your emergency contacts now?", isPresented: $confirmingHelp, titleVisibility: .visible) {
            Button("Send help", role: .destructive) { Task { await model.sendHelp() } }
        }
        if trip.source == .demo && trip.phase == .active {
            Button { model.advanceSample() } label: {
                Label("Advance demo", systemImage: "forward.frame")
                    .font(.footnote)
                    .frame(maxWidth: .infinity)
            }
            .tint(DataStatus.demo.tint)
        }
    }
}

struct LastTripCard: View {
    let trip: TripSummary

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(trip.source == .demo ? "Last trip · Test data" : "Last trip · Trip samples")
                .font(.caption2).foregroundStyle(.secondary)
            MetricRow(title: "Time", value: Formatting.duration(trip.activeSeconds))
            if let average = trip.averageAqi {
                HStack {
                    Text("Avg AQI").font(.footnote).foregroundStyle(.secondary)
                    Spacer()
                    AQIBadge(aqi: average, compact: true)
                }
            }
            if trip.peakAqi > 0 { MetricRow(title: "Peak AQI", value: "\(trip.peakAqi)") }
            Text(trip.endedAt, style: .relative).font(.caption2).foregroundStyle(.secondary)
        }
        .padding(8)
        .background(Color.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 10))
    }
}
