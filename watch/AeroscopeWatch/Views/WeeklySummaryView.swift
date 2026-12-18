import AeroscopeKit
import SwiftUI

/// Seven days of trips finished on this watch. Opt-in, kept only on this watch, deletable.
struct WeeklySummaryView: View {
    @Environment(AeroscopeModel.self) private var model
    @AppStorage("clearair.weeklySummary") private var enabled = false
    @State private var confirmingDelete = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 8) {
                Text("This week").font(.headline)
                if enabled { summary } else { optIn }
            }
        }
        .contentMargins(.horizontal, 6, for: .scrollContent)
        .navigationTitle("This week")
        .confirmationDialog("Delete trip history from this watch?", isPresented: $confirmingDelete, titleVisibility: .visible) {
            Button("Delete", role: .destructive) { model.deleteTripHistory() }
        }
    }

    private var optIn: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("See the trips you finished on this watch over the last 7 days: time on trips and time with readings at Poor or worse.")
                .font(.footnote)
            Text("Stays on this watch. Planned trips don’t count.").font(.caption2).foregroundStyle(.secondary)
            Button("Show my week") { enabled = true }.buttonStyle(.borderedProminent)
        }
    }

    @ViewBuilder private var summary: some View {
        let week = WeeklySummary.make(model.recentTrips, now: model.now, calendar: .current)
        if week.trips == 0 {
            Text("No finished trips in the last 7 days. Start a trip from the Trip page and end it when you arrive.")
                .font(.footnote)
        } else {
            MetricRow(title: "Trips", value: "\(week.trips)")
            MetricRow(title: "On trips", value: Formatting.duration(week.activeSeconds, short: true))
            MetricRow(title: "With readings", value: Formatting.duration(week.readingSeconds, short: true))
            if let poor = week.poorOrWorseSeconds {
                MetricRow(title: "Poor or worse", value: Formatting.duration(poor, short: true))
            }
            DayStrip(days: week.days)
            Text(coverage(week)).font(.caption2).foregroundStyle(.secondary)
        }
        Text("From readings near you during each trip (AQI). Not a measure of what you breathed in.")
            .font(.caption2).foregroundStyle(.secondary)
        if !model.recentTrips.isEmpty {
            Button("Delete trip history", role: .destructive) { confirmingDelete = true }
        }
        Button("Turn off summary") { enabled = false }.font(.footnote)
    }

    private func coverage(_ week: WeeklySummary) -> String {
        var parts = ["Trips on \(week.daysWithTrips) of 7 days"]
        let gap = week.activeSeconds - week.readingSeconds
        if gap >= 60 { parts.append("\(Formatting.duration(gap, short: true)) without a reading") }
        if week.tripsWithoutReadings > 0 { parts.append("\(week.tripsWithoutReadings) trip(s) with no reading") }
        return parts.joined(separator: " · ")
    }
}

/// One bar per day; an empty day is a gap, not good air.
private struct DayStrip: View {
    let days: [WeeklySummary.Day]
    var body: some View {
        let peak = max(1, days.map(\.activeSeconds).max() ?? 1)
        HStack(alignment: .bottom, spacing: 3) {
            ForEach(days, id: \.start) { day in
                VStack(spacing: 2) {
                    RoundedRectangle(cornerRadius: 2)
                        .fill(day.trips > 0 ? Color.cyan : Color.secondary.opacity(0.25))
                        .frame(height: day.trips > 0 ? max(4, 28 * day.activeSeconds / peak) : 2)
                    Text(day.start.formatted(.dateTime.weekday(.narrow))).font(.system(size: 9)).foregroundStyle(.secondary)
                }
                .frame(maxWidth: .infinity)
            }
        }
        .frame(height: 40)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(days.map { "\($0.start.formatted(.dateTime.weekday(.wide))): \($0.trips) trips" }.joined(separator: ", "))
    }
}
