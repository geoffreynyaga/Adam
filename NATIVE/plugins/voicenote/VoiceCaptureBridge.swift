import Foundation
import React
import WidgetKit

private let kVoiceModePendingKey = "pendingVoiceCaptureMode"
private let kVoiceTextPendingKey = "pendingVoiceCaptureText"
private let kWidgetAppGroupId = "group.com.afosi.adam"
private let kWidgetStorageKey = "todayTasks"

// RCTEventEmitter bridge between the App Intent (native) and VoiceContext (JS).
// Two delivery paths for reliability:
//   1. NSNotification (live): fires when perform() runs — covers warm starts and
//      cold starts once JS event listener is registered.
//   2. checkAndClearFlag (backup): called from JS on mount — covers the narrow
//      cold-start window where the notification fires before the listener registers.
@objc(VoiceCaptureBridge)
class VoiceCaptureBridge: RCTEventEmitter {
  private var hasListeners = false

  override init() {
    super.init()
    NotificationCenter.default.addObserver(
      self,
      selector: #selector(handleVoiceRequested),
      name: kVoiceCaptureNotification,
      object: nil
    )
  }

  deinit {
    NotificationCenter.default.removeObserver(self)
  }

  @objc private func handleVoiceRequested() {
    if hasListeners {
      let mode = UserDefaults.standard.string(forKey: kVoiceModePendingKey) ?? "task"
      let text = UserDefaults.standard.string(forKey: kVoiceTextPendingKey)
      UserDefaults.standard.removeObject(forKey: kVoiceModePendingKey)
      UserDefaults.standard.removeObject(forKey: kVoiceTextPendingKey)
      var body: [String: Any] = ["mode": mode]
      if let text { body["text"] = text }
      sendEvent(withName: "voiceCaptureRequested", body: body)
    }
  }

  // Called from JS on mount as a backup. Resolves a dictionary with the pending
  // mode ("task" | "finance") and, when Siri dictated it, the captured text;
  // resolves nil if nothing is pending.
  @objc func checkAndClearFlag(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    guard let mode = UserDefaults.standard.string(forKey: kVoiceModePendingKey) else {
      resolve(nil)
      return
    }
    let text = UserDefaults.standard.string(forKey: kVoiceTextPendingKey)
    UserDefaults.standard.removeObject(forKey: kVoiceModePendingKey)
    UserDefaults.standard.removeObject(forKey: kVoiceTextPendingKey)
    var result: [String: Any] = ["mode": mode]
    if let text { result["text"] = text }
    resolve(result)
  }

  // Called from JS with the today-tasks JSON. Writes it into the App Group
  // container the widget reads, then forces the widget to refresh now.
  @objc func writeWidgetData(_ json: String) {
    let defaults = UserDefaults(suiteName: kWidgetAppGroupId)
    defaults?.set(json, forKey: kWidgetStorageKey)
    if #available(iOS 14.0, *) {
      WidgetCenter.shared.reloadAllTimelines()
    }
  }

  override func supportedEvents() -> [String]! {
    ["voiceCaptureRequested"]
  }

  override func startObserving() {
    hasListeners = true
  }

  override func stopObserving() {
    hasListeners = false
  }

  @objc override static func requiresMainQueueSetup() -> Bool { true }
}
