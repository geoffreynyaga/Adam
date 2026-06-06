import Foundation
import React

private let kVoicePendingKey = "pendingVoiceCapture"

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
      UserDefaults.standard.removeObject(forKey: kVoicePendingKey)
      sendEvent(withName: "voiceCaptureRequested", body: nil)
    }
  }

  // Called from JS on mount as a backup. Clears the flag and returns whether
  // a voice capture was pending that the notification path may have missed.
  @objc func checkAndClearFlag(
    _ resolve: @escaping RCTPromiseResolveBlock,
    rejecter reject: @escaping RCTPromiseRejectBlock
  ) {
    let pending = UserDefaults.standard.bool(forKey: kVoicePendingKey)
    if pending {
      UserDefaults.standard.removeObject(forKey: kVoicePendingKey)
    }
    resolve(pending)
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
