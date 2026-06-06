import AppIntents
import Foundation

// iOS-only. App Intent + Siri shortcut that launches the app straight into
// voice capture. The intent opens a deep link; expo-router consumes it on both
// cold launch (initial URL) and warm foreground (url event), and the
// /voice-capture route auto-starts the recognizer. No native module, no shared
// flag, no App Group (App Groups need a paid Apple account; this does not).

@available(iOS 18.0, *)
struct StartVoiceNoteIntent: AppIntent {
  static var title: LocalizedStringResource = "Start a voice note"

  // Bring the app to the foreground when Siri / Shortcuts runs this.
  static var openAppWhenRun: Bool = true

  @MainActor
  func perform() async throws -> some IntentResult & OpensIntent {
    // Triple slash => empty host, pathname "/voice-capture" (expo-router route).
    let url = URL(string: "native:///voice-capture")!
    return .result(opensIntent: OpenURLIntent(url))
  }
}

@available(iOS 18.0, *)
struct VoiceNoteAppShortcuts: AppShortcutsProvider {
  // The \(.applicationName) token is required by App Intents and resolves to
  // this app's display name, so the spoken phrase is e.g.
  // "Start a voice note in NATIVE".
  static var appShortcuts: [AppShortcut] {
    AppShortcut(
      intent: StartVoiceNoteIntent(),
      phrases: [
        "Start a voice note in \(.applicationName)",
        "Take a voice note in \(.applicationName)",
        "New voice note in \(.applicationName)",
      ],
      shortTitle: "Start voice note",
      systemImageName: "mic.fill"
    )
  }
}
