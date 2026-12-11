/// <reference path="Photon/photon-voice.d.ts"/>
var __extends = (this && this.__extends) || (function () {
    var extendStatics = function (d, b) {
        extendStatics = Object.setPrototypeOf ||
            ({ __proto__: [] } instanceof Array && function (d, b) { d.__proto__ = b; }) ||
            function (d, b) { for (var p in b) if (Object.prototype.hasOwnProperty.call(b, p)) d[p] = b[p]; };
        return extendStatics(d, b);
    };
    return function (d, b) {
        if (typeof b !== "function" && b !== null)
            throw new TypeError("Class extends value " + String(b) + " is not a constructor or null");
        extendStatics(d, b);
        function __() { this.constructor = d; }
        d.prototype = b === null ? Object.create(b) : (__.prototype = b.prototype, new __());
    };
})();
// For Photon Cloud Application access create cloud-app-info.js file in the root directory (next to default.html) and place next lines in it:
//var AppInfo = {
//    MasterAddress: "master server address:port",
//    AppId: "your app id",
//    AppVersion: "your app version",
//}
// fetching app info global variable while in global context
var DemoWss = this["AppInfo"] && this["AppInfo"]["Wss"];
var DemoAppId = this["AppInfo"] && this["AppInfo"]["AppId"] ? this["AppInfo"]["AppId"] : "<no-app-id>";
var DemoAppVersion = this["AppInfo"] && this["AppInfo"]["AppVersion"] ? this["AppInfo"]["AppVersion"] : "";
var DemoRegion = this["AppInfo"] && this["AppInfo"]["Region"];
var Demo = /** @class */ (function (_super) {
    __extends(Demo, _super);
    function Demo() {
        var _this = _super.call(this, DemoWss ? Photon.ConnectionProtocol.Wss : Photon.ConnectionProtocol.Ws, DemoAppId, DemoAppVersion) || this;
        _this.logger = new Photon.Logger("Demo:");
        _this.logger.info("Init", _this.getNameServerAddress(), DemoAppId, DemoAppVersion);
        // LoadBalancing logging
        _this.setLogLevel(Photon.LogLevel.INFO);
        // Voice logging
        Photon.Voice.setLogLevel(Photon.LogLevel.INFO);
        return _this;
    }
    Demo.prototype.onError = function (errorCode, errorMsg) {
        this.logger.error("Error " + errorCode + ": " + errorMsg, "#c20");
    };
    Demo.prototype.onStateChange = function (state) {
        var LBC = Photon.LoadBalancing.LoadBalancingClient;
        var stateText = document.getElementById("info");
        stateText.textContent = LBC.StateToName(this.state());
        switch (state) {
            case LBC.State.JoinedLobby:
                this.joinRandomOrCreateRoom({}, "PhotonVoice");
        }
    };
    Demo.prototype.start = function () {
        var _this = this;
        this.connectToRegionMaster(DemoRegion || "EU");
        // User action on a new remote voice in the room. Creates decoder, player and a cleanup procedure to be called on the remote voice removal.
        var remoteVoiceAction = function (playerId, voiceId, voiceInfo) {
            if (voiceInfo.codec == Photon.Voice.Codec.AUDIO_OPUS) {
                return _this.handleRemoteVoiceAudio(voiceInfo, 200);
            }
            else {
                var videoElement_1 = document.createElement("canvas");
                document.getElementById("remotevideo").appendChild(videoElement_1);
                return _this.handleRemoteVoiceVideo(voiceInfo, videoElement_1);
            }
        };
        this.voiceClient.setOnRemoteVoiceInfoAction(remoteVoiceAction);
        var micInfo = Photon.Voice.createOpusVoiceInfo(/* voice (Opus) sample rate*/ 48000, /* channels */ 1, /* frameSize */ 60000, /* bitrate */ 30000);
        var micSource = Photon.Voice.createMicrophone("", micInfo);
        var micVoice = this.voiceClient.createLocalVoiceAudioFromSource(micInfo, micSource);
        var videoElement = document.createElement("video");
        videoElement.className = 'localvideo';
        document.getElementById("localvideo").appendChild(videoElement);
        var videoInfo = Photon.Voice.createVideoVoiceInfo(Photon.Voice.Codec.VIDEO_H264, 400000, 720, 480, 30, 30);
        var encoder = Photon.Voice.createCameraEncoder("", videoInfo, videoElement); // encoder is owned by LocalVoice
        var videoVoice = this.voiceClient.createLocalVoice(videoInfo, encoder);
        videoVoice.setFragment(true);
    };
    return Demo;
}(Photon.Voice.LoadBalancingVoiceClient));
Photon.setOnLoad(function () {
    return window.onload = function () { return new Demo().start(); };
});
