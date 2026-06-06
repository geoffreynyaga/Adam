import AppIntents
import Foundation

let kVoiceCaptureNotification = Notification.Name("VoiceCaptureRequested")
private let kVoicePendingKey = "pendingVoiceCapture"

// iOS-only. Registers the Siri phrase "Start a voice note in <app>".
// On invoke: writes a UserDefaults flag and posts NSNotification so the
// React Native bridge (VoiceCaptureBridge) can emit to JS.
// No OpenURLIntent — iOS does not reliably call application:openURL:options:
// when an app opens its own custom URL scheme via App Intents.
@available(iOS 16.0, *)
struct StartVoiceNoteIntent: AppIntent {
  static var title: LocalizedStringResource = "Start a voice note"
  static var openAppWhenRun: Bool = true

  @MainActor
  func perform() async throws -> some IntentResult {
    UserDefaults.standard.set(true, forKey: kVoicePendingKey)
    NotificationCenter.default.post(name: kVoiceCaptureNotification, object: nil)
    return .result()
  }
}

@available(iOS 16.0, *)
struct VoiceNoteAppShortcuts: AppShortcutsProvider {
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
