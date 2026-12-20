import AeroscopeKit
import SwiftUI
import UserNotifications

/// One local reminder per day. Only use advice close to its generation time.
/// The remaining dates get a neutral prompt until watchOS grants a refresh.
@MainActor @Observable
final class LeaveReminder {
    private let center = UNUserNotificationCenter.current()
    private let defaults = UserDefaults.standard
    private let key = "clearair.leaveMinute"
    private let ids = (0..<28).map { "clearair.leave.\($0)" }
    private var generation = UUID()
    private(set) var minute = UserDefaults.standard.object(forKey: "clearair.leaveMinute") as? Int
    private(set) var error: String?

    func disable() {
        generation = UUID()
        minute = nil
        defaults.removeObject(forKey: key)
        center.removePendingNotificationRequests(withIdentifiers: ids)
        center.removeDeliveredNotifications(withIdentifiers: ids)
        error = nil
    }

    func save(_ value: Int, answer: CommuteAnswer?) async {
        guard (try? await center.requestAuthorization(options: [.alert, .sound])) == true else {
            error = "Allow notifications in Settings."
            return
        }
        minute = value
        defaults.set(value, forKey: key)
        await update(answer)
    }

    func update(_ answer: CommuteAnswer?) async {
        guard let minute else { return }
        let token = UUID()
        generation = token
        let calendar = Calendar.current
        let time = DateComponents(hour: minute / 60, minute: minute % 60)
        guard let next = calendar.nextDate(after: .now, matching: time, matchingPolicy: .nextTime) else { return }
        error = nil
        for (i, id) in ids.enumerated() {
            guard generation == token, !Task.isCancelled else { return }
            guard let date = calendar.date(byAdding: .day, value: i, to: next) else { continue }
            let content = UNMutableNotificationContent()
            content.title = "ClearAir"
            content.body = "Time to leave. Open ClearAir for your trip."
            if let answer, (0..<3600).contains(date.timeIntervalSince(answer.generatedAt)) {
                content.title = answer.cold?.layers == true ? "Time to leave · Wear a jacket" : "Time to leave"
                content.body = answer.glance.reminder + "\n" + answer.glance.source
            }
            content.sound = .default
            let trigger = UNCalendarNotificationTrigger(dateMatching: calendar.dateComponents([.year,.month,.day,.hour,.minute], from: date), repeats: false)
            do { try await center.add(UNNotificationRequest(identifier: id, content: content, trigger: trigger)) }
            catch { self.error = "Could not schedule the reminder."; return }
            if self.minute == nil { center.removePendingNotificationRequests(withIdentifiers: [id]); return }
        }
    }
}

struct SettingsView: View {
    @Environment(AeroscopeModel.self) private var model
    @Environment(LeaveReminder.self) private var reminder
    @State private var time = Date().addingTimeInterval(120)
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                Text("Settings").font(.headline)
                SafetySection()
                Divider()
                if model.commute != nil {
                    Text("Leave reminder").font(.caption2).foregroundStyle(.secondary)
                    Text(reminder.minute == nil
                         ? "Off. Get a daily nudge with your trip’s air before you leave."
                         : "Daily. If the advice is over an hour old, it just asks you to open ClearAir.")
                        .font(.caption2)
                    DatePicker("Leave time", selection: $time, displayedComponents: .hourAndMinute)
                    Button(reminder.minute == nil ? "Set reminder" : "Save time") {
                        let parts = Calendar.current.dateComponents([.hour,.minute], from: time)
                        Task { await reminder.save((parts.hour ?? 0) * 60 + (parts.minute ?? 0), answer: model.answer) }
                    }
                    if reminder.minute != nil {
                        Button("Turn off", role: .destructive) { reminder.disable() }
                    }
                    if let error = reminder.error { Text(error).font(.caption2).foregroundStyle(.orange) }
                }
                Divider()
                Text("Data source").font(.caption2).foregroundStyle(.secondary)
                Text(model.commute?.fixture != nil ? "Test data" : model.backendSettings.hostLabel ?? "Not configured").font(.footnote)
                Divider()
                AccountSection()
            }
        }
        .contentMargins(.horizontal, 6, for: .scrollContent)
        .onAppear {
            if let minute = reminder.minute {
                time = Calendar.current.date(bySettingHour: minute/60, minute: minute%60, second: 0, of: .now) ?? time
            }
        }
    }
}

/// Cold check-in: the name contacts see, on or off, and how many contacts have confirmed.
private struct SafetySection: View {
    @Environment(AeroscopeModel.self) private var model
    @Environment(HeartRateAdapter.self) private var heartRate
    @State private var name = ""
    @State private var enabled = true
    @AppStorage(HeartRateAdapter.optInKey) private var includeHeartRate = false

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("Cold check-in").font(.caption2).foregroundStyle(.secondary)
            Toggle("Ask if I'm OK", isOn: $enabled).onChange(of: enabled) { _, v in model.checkInEnabled = v }
            Text("During a cold trip, if you stop moving for 20 minutes the watch asks. After 60 seconds without a response, ClearAir tries to alert confirmed contacts. Delivery depends on the alert service.")
                .font(.caption2)
            TextField("Your name for alerts", text: $name).onSubmit { model.wearerName = name }
            Toggle("Include heart rate in alerts", isOn: $includeHeartRate)
                .onChange(of: includeHeartRate) { _, on in if on { Task { await heartRate.requestAccess() } } }
            Text("For your contacts' context only. Off by default.").font(.caption2).foregroundStyle(.secondary)
            if let n = model.confirmedContacts {
                Text(n == 0 ? "No confirmed contacts yet" : n == 1 ? "1 confirmed contact" : "\(n) confirmed contacts").font(.footnote)
            }
            Text("On your phone, open Settings → Emergency contacts. This isn't a medical device.").font(.caption2).foregroundStyle(.secondary)
        }
        .onAppear {
            name = model.wearerName
            enabled = model.checkInEnabled
        }
        .task { await model.refreshContacts() }
    }
}
