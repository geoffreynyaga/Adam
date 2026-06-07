#import <React/RCTBridgeModule.h>
#import <React/RCTEventEmitter.h>

@interface RCT_EXTERN_MODULE(VoiceCaptureBridge, RCTEventEmitter)
RCT_EXTERN_METHOD(checkAndClearFlag:(RCTPromiseResolveBlock)resolve
                  rejecter:(RCTPromiseRejectBlock)reject)
RCT_EXTERN_METHOD(writeWidgetData:(NSString *)json)
@end
