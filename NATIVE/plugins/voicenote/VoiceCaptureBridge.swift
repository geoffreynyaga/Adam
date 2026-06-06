import Foundation
import React
import WidgetKit

private let kVoiceModePendingKey = "pendingVoiceCaptureMode"
private let kWidgetAppGroupId = "group.com.geoffreynyaga.adam"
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
      UserDefaults.standard.removeObject(forKey: kVoiceModePendingKey)
      sendEvent(withName: "voiceCaptureRequested", body: ["mode": mode])
    }
  }

  // Called from JS on mount as a backup. Returns the pending mode string
  // ("task" | "finance") or nil if nothing is pending.
  @objc func checkAndClearFlag(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    let mode = UserDefaults.standard.string(forKey: kVoiceModePendingKey)
    if mode != nil {
      UserDefaults.standard.removeObject(forKey: kVoiceModePendingKey)
    }
    resolve(mode)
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
