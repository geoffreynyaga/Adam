import AppIntents
import Foundation

let kVoiceCaptureNotification = Notification.Name("VoiceCaptureRequested")
private let kVoiceModePendingKey = "pendingVoiceCaptureMode"
private let kVoiceTextPendingKey = "pendingVoiceCaptureText"

// Writes a mode string (and, when Siri captured it, the dictated text) to
// UserDefaults and fires an NSNotification so the React Native bridge can
// deliver the event to JS. openAppWhenRun brings the app to the foreground
// before JS picks up the event.
//
// The `text` parameter is required, so Siri prompts for it ("What do you want
// to capture?") and dictates the answer with its own speech engine before the
// app opens. The app then submits that text directly instead of running its
// own in-app dictation. The text is persisted first, so a slow or failed app
// launch never loses it: JS reads the pending text on next mount.

@available(iOS 16.0, *)
struct StartVoiceNoteIntent: AppIntent {
  static var title: LocalizedStringResource = "Start a voice note"
  static var openAppWhenRun: Bool = true

  @Parameter(
    title: "What to capture",
    requestValueDialog: "What do you want to capture?"
  )
  var text: String

  @MainActor
  func perform() async throws -> some IntentResult {
    UserDefaults.standard.set("task", forKey: kVoiceModePendingKey)
    persist(text: text)
    NotificationCenter.default.post(name: kVoiceCaptureNotification, object: nil)
    return .result()
  }
}

@available(iOS 16.0, *)
struct StartFinanceCaptureIntent: AppIntent {
  static var title: LocalizedStringResource = "Log money"
  static var openAppWhenRun: Bool = true

  @Parameter(
    title: "What to log",
    requestValueDialog: "What did you spend or earn?"
  )
  var text: String

  @MainActor
  func perform() async throws -> some IntentResult {
    UserDefaults.standard.set("finance", forKey: kVoiceModePendingKey)
    persist(text: text)
    NotificationCenter.default.post(name: kVoiceCaptureNotification, object: nil)
    return .result()
  }
}

@available(iOS 16.0, *)
private func persist(text: String) {
  let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
  if trimmed.isEmpty {
    UserDefaults.standard.removeObject(forKey: kVoiceTextPendingKey)
  } else {
    UserDefaults.standard.set(trimmed, forKey: kVoiceTextPendingKey)
  }
}

@available(iOS 16.0, *)
struct VoiceNoteAppShortcuts: AppShortcutsProvider {
  static var appShortcuts: [AppShortcut] {
    AppShortcut(
      intent: StartVoiceNoteIntent(),
      phrases: [
        "\(.applicationName), capture",
        "Capture in \(.applicationName)",
      ],
      shortTitle: "Capture",
      systemImageName: "mic.fill"
    )
    AppShortcut(
      intent: StartFinanceCaptureIntent(),
      phrases: [
        "\(.applicationName), expense",
        "Expense in \(.applicationName)",
      ],
      shortTitle: "Expense",
      systemImageName: "banknote"
    )
  }
}
