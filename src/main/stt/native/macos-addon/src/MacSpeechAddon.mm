// macOS Speech Swift 核心的 N-API、AsyncWorker 与线程安全事件桥。
#include <napi.h>

#include <cstddef>
#include <cstdint>
#include <cmath>
#include <memory>
#include <string>

extern "C" char* mac_speech_copy_authorization_status(void);
extern "C" char* mac_speech_request_authorization_status(void);
extern "C" char* mac_speech_copy_input_devices(void);
extern "C" char* mac_speech_start(const char*, void (*)(const char*, void*),
                                  void (*)(const char*, void*),
                                  void (*)(const char*, void*), void*);
extern "C" char* mac_speech_send_audio(const unsigned char*, size_t, double,
                                        uint32_t, uint32_t);
extern "C" void mac_speech_update_silence_ms(double);
extern "C" char* mac_speech_rotate_transcript_segment_at_send(void);
extern "C" char* mac_speech_transcribe_file(const char*);
extern "C" void mac_speech_cancel_file_transcription(const char*);
extern "C" char* mac_speech_stop(void);
extern "C" void mac_speech_cancel(void);
extern "C" void mac_speech_free_string(char* pointer);

namespace {

Napi::Value ParseJson(Napi::Env env, const std::string& json) {
  return env.Global().Get("JSON").As<Napi::Object>().Get("parse")
      .As<Napi::Function>().Call({Napi::String::New(env, json)});
}

std::string Stringify(Napi::Env env, Napi::Value value) {
  return env.Global().Get("JSON").As<Napi::Object>().Get("stringify")
      .As<Napi::Function>().Call({value}).As<Napi::String>().Utf8Value();
}

std::string CopySwiftString(char* pointer) {
  if (pointer == nullptr) return {};
  std::string value(pointer);
  mac_speech_free_string(pointer);
  return value;
}

Napi::Promise ResolvedPromise(Napi::Env env, Napi::Value value) {
  auto deferred = Napi::Promise::Deferred::New(env);
  deferred.Resolve(value);
  return deferred.Promise();
}

struct RuntimeCallbacks {
  Napi::ThreadSafeFunction partial;
  Napi::ThreadSafeFunction final;
  Napi::ThreadSafeFunction error;
};

std::unique_ptr<RuntimeCallbacks> runtimeCallbacks;

void QueueText(Napi::ThreadSafeFunction& tsfn, const char* value,
               bool parseJson) {
  auto* payload = new std::string(value == nullptr ? "" : value);
  tsfn.NonBlockingCall(payload, [parseJson](Napi::Env env, Napi::Function fn,
                                            std::string* text) {
    if (parseJson) fn.Call({ParseJson(env, *text)});
    else fn.Call({Napi::String::New(env, *text)});
    delete text;
  });
}

void OnPartial(const char* value, void* context) {
  QueueText(static_cast<RuntimeCallbacks*>(context)->partial, value, true);
}
void OnFinal(const char* value, void* context) {
  QueueText(static_cast<RuntimeCallbacks*>(context)->final, value, true);
}
void OnError(const char* value, void* context) {
  QueueText(static_cast<RuntimeCallbacks*>(context)->error, value, true);
}

void ReleaseRuntimeCallbacks() {
  if (!runtimeCallbacks) return;
  runtimeCallbacks->partial.Release();
  runtimeCallbacks->final.Release();
  runtimeCallbacks->error.Release();
  runtimeCallbacks.reset();
}

Napi::Value GetAuthorizationStatus(const Napi::CallbackInfo& info) {
  Napi::Env env = info.Env();
  const auto json = CopySwiftString(mac_speech_copy_authorization_status());
  if (json.empty()) {
    Napi::Error::New(env, "Failed to encode authorization status")
        .ThrowAsJavaScriptException();
    return env.Undefined();
  }
  return ResolvedPromise(env, ParseJson(env, json));
}

class AuthorizationWorker final : public Napi::AsyncWorker {
 public:
  explicit AuthorizationWorker(Napi::Env env)
      : Napi::AsyncWorker(env), deferred_(Napi::Promise::Deferred::New(env)) {}
  Napi::Promise Promise() const { return deferred_.Promise(); }
  void Execute() override {
    json_ = CopySwiftString(mac_speech_request_authorization_status());
    if (json_.empty()) SetError("Failed to request authorization status");
  }
  void OnOK() override { deferred_.Resolve(ParseJson(Env(), json_)); }
  void OnError(const Napi::Error& error) override { deferred_.Reject(error.Value()); }
 private:
  Napi::Promise::Deferred deferred_;
  std::string json_;
};

/** 中文：在 Worker 线程等待 Apple Speech URL 文件识别，避免阻塞 Electron 主线程。 */
class FileTranscriptionWorker final : public Napi::AsyncWorker {
 public:
  FileTranscriptionWorker(
      /** 中文：N-API 所属的 JavaScript 运行环境。 */ Napi::Env env,
      /** 中文：序列化后的文件转写请求。 */ std::string request)
      : Napi::AsyncWorker(env),
        deferred_(Napi::Promise::Deferred::New(env)),
        request_(std::move(request)) {}

  Napi::Promise Promise() const { return deferred_.Promise(); }

  void Execute() override {
    json_ = CopySwiftString(mac_speech_transcribe_file(request_.c_str()));
    if (json_.empty()) SetError("Failed to transcribe audio file");
  }

  void OnOK() override {
    auto value = ParseJson(Env(), json_).As<Napi::Object>();
    if (value.Has("errorCode") && value.Get("errorCode").IsString()) {
      auto error = Napi::Object::New(Env());
      error.Set("code", value.Get("errorCode"));
      if (value.Has("errorReason")) {
        error.Set("reason", value.Get("errorReason"));
      }
      deferred_.Reject(error);
      return;
    }
    deferred_.Resolve(value);
  }

  void OnError(const Napi::Error& error) override {
    deferred_.Reject(error.Value());
  }

 private:
  Napi::Promise::Deferred deferred_;
  std::string request_;
  std::string json_;
};

Napi::Value RequestAuthorization(const Napi::CallbackInfo& info) {
  auto* worker = new AuthorizationWorker(info.Env());
  auto promise = worker->Promise();
  worker->Queue();
  return promise;
}

Napi::Value ListInputDevices(const Napi::CallbackInfo& info) {
  Napi::Env env = info.Env();
  const auto json = CopySwiftString(mac_speech_copy_input_devices());
  if (json.empty()) {
    Napi::Error::New(env, "Failed to encode input devices")
        .ThrowAsJavaScriptException();
    return env.Undefined();
  }
  return ResolvedPromise(env, ParseJson(env, json));
}

Napi::Value Start(const Napi::CallbackInfo& info) {
  Napi::Env env = info.Env();
  if (info.Length() < 2 || !info[0].IsObject() || !info[1].IsObject()) {
    Napi::TypeError::New(env, "start requires config and handlers")
        .ThrowAsJavaScriptException();
    return env.Undefined();
  }
  ReleaseRuntimeCallbacks();
  auto handlers = info[1].As<Napi::Object>();
  runtimeCallbacks = std::make_unique<RuntimeCallbacks>(RuntimeCallbacks{
      Napi::ThreadSafeFunction::New(env, handlers.Get("onPartial").As<Napi::Function>(), "macSpeechPartial", 0, 1),
      Napi::ThreadSafeFunction::New(env, handlers.Get("onFinal").As<Napi::Function>(), "macSpeechFinal", 0, 1),
      Napi::ThreadSafeFunction::New(env, handlers.Get("onError").As<Napi::Function>(), "macSpeechError", 0, 1),
  });
  const auto config = Stringify(env, info[0]);
  const auto error = CopySwiftString(mac_speech_start(
      config.c_str(), OnPartial, OnFinal, OnError, runtimeCallbacks.get()));
  if (!error.empty()) {
    ReleaseRuntimeCallbacks();
    Napi::Error::New(env, error).ThrowAsJavaScriptException();
    return env.Undefined();
  }
  return ResolvedPromise(env, env.Undefined());
}

Napi::Value SendAudio(const Napi::CallbackInfo& info) {
  Napi::Env env = info.Env();
  if (info.Length() < 1 || !info[0].IsObject()) {
    Napi::TypeError::New(env, "sendAudio requires an audio input object")
        .ThrowAsJavaScriptException();
    return env.Undefined();
  }

  auto input = info[0].As<Napi::Object>();
  auto audioValue = input.Get("audio");
  auto formatValue = input.Get("format");
  if (!audioValue.IsTypedArray() || !formatValue.IsObject()) {
    Napi::TypeError::New(env, "sendAudio requires typed audio and format")
        .ThrowAsJavaScriptException();
    return env.Undefined();
  }

  auto audio = audioValue.As<Napi::Uint8Array>();
  auto format = formatValue.As<Napi::Object>();
  auto sampleRateValue = format.Get("sampleRate");
  auto channelsValue = format.Get("channels");
  auto bitDepthValue = format.Get("bitDepth");
  if (!sampleRateValue.IsNumber() || !channelsValue.IsNumber() ||
      !bitDepthValue.IsNumber()) {
    Napi::TypeError::New(env, "sendAudio requires numeric audio format")
        .ThrowAsJavaScriptException();
    return env.Undefined();
  }

  const double sampleRate = sampleRateValue.As<Napi::Number>().DoubleValue();
  const double channelsNumber =
      channelsValue.As<Napi::Number>().DoubleValue();
  const double bitDepthNumber =
      bitDepthValue.As<Napi::Number>().DoubleValue();
  if (!std::isfinite(sampleRate) || sampleRate <= 0 ||
      !std::isfinite(channelsNumber) || channelsNumber < 1 ||
      channelsNumber > 8 || std::floor(channelsNumber) != channelsNumber ||
      bitDepthNumber != 16 || audio.ByteLength() == 0) {
    Napi::TypeError::New(env, "sendAudio received invalid audio format")
        .ThrowAsJavaScriptException();
    return env.Undefined();
  }

  // 中文：N-API 只负责校验并把统一音频字节转交 Swift，不参与 Speech 业务判断。
  const auto error = CopySwiftString(mac_speech_send_audio(
      audio.Data(), audio.ByteLength(), sampleRate,
      static_cast<uint32_t>(channelsNumber),
      static_cast<uint32_t>(bitDepthNumber)));
  if (!error.empty()) {
    Napi::Error::New(env, error).ThrowAsJavaScriptException();
    return env.Undefined();
  }
  return ResolvedPromise(env, env.Undefined());
}

Napi::Value UpdateConfig(const Napi::CallbackInfo& info) {
  if (info.Length() > 0 && info[0].IsObject()) {
    auto value = info[0].As<Napi::Object>().Get("autoCommitSilenceMs");
    if (value.IsNumber()) mac_speech_update_silence_ms(value.As<Napi::Number>());
  }
  return info.Env().Undefined();
}

Napi::Value RotateTranscriptSegmentAtSend(const Napi::CallbackInfo& info) {
  Napi::Env env = info.Env();
  const auto json = CopySwiftString(
      mac_speech_rotate_transcript_segment_at_send());
  return json.empty() ? env.Null() : ParseJson(env, json);
}

/** 中文：启动一个后台文件识别 Worker，保持公共 IPC Promise 形状。 */
Napi::Value TranscribeFile(const Napi::CallbackInfo& info) {
  Napi::Env env = info.Env();
  if (info.Length() < 1 || !info[0].IsObject()) {
    Napi::TypeError::New(env, "transcribeFile requires a request object")
        .ThrowAsJavaScriptException();
    return env.Undefined();
  }
  auto* worker = new FileTranscriptionWorker(env, Stringify(env, info[0]));
  auto promise = worker->Promise();
  worker->Queue();
  return promise;
}

/** 中文：按稳定请求 ID取消后台文件识别 Worker 对应的 Swift 任务。 */
Napi::Value CancelFileTranscription(const Napi::CallbackInfo& info) {
  if (info.Length() > 0 && info[0].IsString()) {
    const auto requestId = info[0].As<Napi::String>().Utf8Value();
    mac_speech_cancel_file_transcription(requestId.c_str());
  }
  return info.Env().Undefined();
}

Napi::Value Stop(const Napi::CallbackInfo& info) {
  Napi::Env env = info.Env();
  const auto json = CopySwiftString(mac_speech_stop());
  ReleaseRuntimeCallbacks();
  return ResolvedPromise(env, json.empty() ? env.Null() : ParseJson(env, json));
}

Napi::Value Cancel(const Napi::CallbackInfo& info) {
  Napi::Env env = info.Env();
  mac_speech_cancel();
  ReleaseRuntimeCallbacks();
  return ResolvedPromise(env, env.Undefined());
}

Napi::Object Init(Napi::Env env, Napi::Object exports) {
  exports.Set("nativeApiVersion", "6");
  exports.Set("getAuthorizationStatus", Napi::Function::New(env, GetAuthorizationStatus));
  exports.Set("requestAuthorization", Napi::Function::New(env, RequestAuthorization));
  exports.Set("listInputDevices", Napi::Function::New(env, ListInputDevices));
  exports.Set("start", Napi::Function::New(env, Start));
  exports.Set("sendAudio", Napi::Function::New(env, SendAudio));
  exports.Set("updateConfig", Napi::Function::New(env, UpdateConfig));
  exports.Set("rotateTranscriptSegmentAtSend",
              Napi::Function::New(env, RotateTranscriptSegmentAtSend));
  exports.Set("transcribeFile", Napi::Function::New(env, TranscribeFile));
  exports.Set("cancelFileTranscription",
              Napi::Function::New(env, CancelFileTranscription));
  exports.Set("stop", Napi::Function::New(env, Stop));
  exports.Set("cancel", Napi::Function::New(env, Cancel));
  exports.Set("shutdown", Napi::Function::New(env, Cancel));
  return exports;
}

}  // namespace

NODE_API_MODULE(macSpeechNative, Init)
