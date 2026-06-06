import AppIntents
import Foundation

let kVoiceCaptureNotification = Notification.Name("VoiceCaptureRequested")
private let kVoiceModePendingKey = "pendingVoiceCaptureMode"

// Writes a mode string to UserDefaults and fires an NSNotification so the
// React Native bridge can deliver the event to JS. openAppWhenRun brings
// the app to the foreground before JS picks up the event.

@available(iOS 16.0, *)
struct StartVoiceNoteIntent: AppIntent {
  static var title: LocalizedStringResource = "Start a voice note"
  static var openAppWhenRun: Bool = true

  @MainActor
  func perform() async throws -> some IntentResult {
    UserDefaults.standard.set("task", forKey: kVoiceModePendingKey)
    NotificationCenter.default.post(name: kVoiceCaptureNotification, object: nil)
    return .result()
  }
}

@available(iOS 16.0, *)
struct StartFinanceCaptureIntent: AppIntent {
  static var title: LocalizedStringResource = "Log money"
  static var openAppWhenRun: Bool = true

  @MainActor
  func perform() async throws -> some IntentResult {
    UserDefaults.standard.set("finance", forKey: kVoiceModePendingKey)
    NotificationCenter.default.post(name: kVoiceCaptureNotification, object: nil)
    return .result()
  }
}

@available(iOS 16.0, *)
struct VoiceNoteAppShortcuts: AppShortcutsProvider {
  static var appShortcuts: [AppShortcut] {
    [
      AppShortcut(
        intent: StartVoiceNoteIntent(),
        phrases: [
          "Capture in \(.applicationName)",
          "Start listening in \(.applicationName)",
          "Take a voice note in \(.applicationName)",
        ],
        shortTitle: "Start voice note",
        systemImageName: "mic.fill"
      ),
      AppShortcut(
        intent: StartFinanceCaptureIntent(),
        phrases: [
          "Log money in \(.applicationName)",
          "Capture finance in \(.applicationName)",
          "Add an expense in \(.applicationName)",
        ],
        shortTitle: "Log money",
        systemImageName: "banknote"
      ),
    ]
  }
}
