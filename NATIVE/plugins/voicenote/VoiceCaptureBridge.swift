import Foundation
import React

private let kVoiceModePendingKey = "pendingVoiceCaptureMode"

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
