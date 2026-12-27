import AeroscopeKit
import AVFoundation
import SwiftUI

/// Ask ClearAir by voice: tapping the field opens watchOS dictation (or
/// Scribble). The text goes to /v1/ask; the reply is shown and can be played.
/// The watch never records audio itself.
struct AskView: View {
    @Environment(AeroscopeModel.self) private var model
    @State private var question = ""
    @State private var state: Phase = .idle
    @State private var player = AnswerPlayer()

    enum Phase: Equatable {
        case idle
        case asking(String)
        case answered(String, AskReply)
        case failed(String, String)
    }

    private let examples = ["Shelter near me", "How cold is it tonight?", "रैन बसेरा कहाँ है?"]

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 8) {
                TextField("Ask ClearAir", text: $question)
                    .submitLabel(.send)
                    .onSubmit { send(question) }
                    .disabled(isAsking)
                    .accessibilityHint("Opens dictation. Ask in Hindi or English.")

                switch state {
                case .idle:
                    Text("Ask about a shelter, the cold or a trip, in Hindi or English.")
                        .font(.footnote).foregroundStyle(.secondary)
                    ForEach(examples, id: \.self) { example in
                        Button(example) { send(example) }.font(.footnote)
                    }
                case .asking(let asked):
                    Text("“\(asked)”").font(.footnote).foregroundStyle(.secondary)
                    HStack(spacing: 6) {
                        ProgressView()
                        Text("Getting your answer…").font(.footnote)
                    }
                case .answered(let asked, let reply):
                    Text("“\(asked)”").font(.footnote).foregroundStyle(.secondary)
                    Text(reply.reply)
                        .font(.body)
                        .fixedSize(horizontal: false, vertical: true)
                        .environment(\.locale, Locale(identifier: reply.isHindi ? "hi_IN" : "en_IN"))
                    if let audio = reply.audio {
                        Button {
                            player.isPlaying ? player.stop() : player.play(audio)
                        } label: {
                            Label(player.isPlaying ? "Stop" : (reply.isHindi ? "जवाब सुनें" : "Play answer"),
                                  systemImage: player.isPlaying ? "stop.fill" : "speaker.wave.2.fill")
                        }
                        .buttonStyle(.borderedProminent)
                    }
                    if reply.replyBy == "model" {
                        Text("Worded by AI from ClearAir's data, every number checked.").font(.caption2).foregroundStyle(.secondary)
                    }
                    if let label = reply.testLabel { Text(label).font(.caption2).foregroundStyle(.orange) }
                    Button("Ask something else") { reset() }
                case .failed(let asked, let message):
                    if !asked.isEmpty { Text("“\(asked)”").font(.footnote).foregroundStyle(.secondary) }
                    Label(message, systemImage: "exclamationmark.triangle").font(.footnote)
                    if !asked.isEmpty { Button("Try again") { send(asked) } }
                    Link("Call 14461", destination: URL(string: "tel:14461")!).font(.footnote)
                }

                Text("Sarvam AI in India understands your words (Google Gemini if it's busy). Nothing is saved. Your location goes rounded to about 100 m, only inside Delhi.")
                    .font(.caption2).foregroundStyle(.secondary)
                    .padding(.top, 4)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 7)
        }
        .navigationTitle("Ask")
        .onAppear { model.prepareAsk() }
        #if DEBUG
        .task {
            let args = ProcessInfo.processInfo.arguments
            if let i = args.firstIndex(of: "-ClearAirAsk"), args.indices.contains(i + 1), case .idle = state { send(args[i + 1]) }
        }
        #endif
        .onDisappear { player.stop() }
    }

    private var isAsking: Bool { if case .asking = state { true } else { false } }

    private func reset() {
        player.stop()
        question = ""
        state = .idle
    }

    private func send(_ raw: String) {
        guard !isAsking, let text = AskAPI.clean(raw) else { return }
        player.stop()
        question = ""
        state = .asking(text)
        Task {
            do {
                let reply = try await model.ask(text)
                state = .answered(text, reply)
                // Spoken by default, like the phone: the wearer may not be able to read the screen.
                if let audio = reply.audio { player.play(audio) }
            } catch {
                state = .failed(text, Self.message(for: error))
            }
        }
    }

    static func message(for error: Error) -> String {
        switch error as? AskError {
        case .invalid(let text): return text
        case .unavailable: return "Ask ClearAir can't answer right now. Try again, or call the shelter helpline."
        case .rateLimited: return "Too many questions right now. Try again in a minute."
        case .server, .none: return "Couldn't reach ClearAir. Check your connection and try again."
        }
    }
}

/// Plays one spoken answer through the watch speaker.
@MainActor @Observable
final class AnswerPlayer: NSObject, AVAudioPlayerDelegate {
    private(set) var isPlaying = false
    @ObservationIgnored private var player: AVAudioPlayer?

    func play(_ wav: Data) {
        stop()
        do {
            try AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio)
            try AVAudioSession.sharedInstance().setActive(true)
            let p = try AVAudioPlayer(data: wav)
            p.delegate = self
            player = p
            isPlaying = p.play()
        } catch {
            isPlaying = false
        }
    }

    func stop() {
        player?.stop()
        player = nil
        isPlaying = false
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }

    nonisolated func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) {
        Task { @MainActor in self.isPlaying = false }
    }
}
