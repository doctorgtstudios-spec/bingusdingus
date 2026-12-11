/// <reference path="Photon/photon-voice.d.ts"/>

// For Photon Cloud Application access create cloud-app-info.js file in the root directory (next to default.html) and place next lines in it:
//var AppInfo = {
//    MasterAddress: "master server address:port",
//    AppId: "your app id",
//    AppVersion: "your app version",
//}

// fetching app info global variable while in global context
const DemoWss = this["AppInfo"] && this["AppInfo"]["Wss"];
const DemoAppId = this["AppInfo"] && this["AppInfo"]["AppId"] ? this["AppInfo"]["AppId"] : "<no-app-id>";
const DemoAppVersion = this["AppInfo"] && this["AppInfo"]["AppVersion"] ? this["AppInfo"]["AppVersion"] : "";
const DemoRegion = this["AppInfo"] && this["AppInfo"]["Region"];

class Demo extends Photon.Voice.LoadBalancingVoiceClient {
    logger = new Photon.Logger("Demo:");

    constructor() {
        super(DemoWss ? Photon.ConnectionProtocol.Wss : Photon.ConnectionProtocol.Ws, DemoAppId, DemoAppVersion);
        this.logger.info("Init", this.getNameServerAddress(), DemoAppId, DemoAppVersion);
        // LoadBalancing logging
        this.setLogLevel(Photon.LogLevel.INFO);
        // Voice logging
        Photon.Voice.setLogLevel(Photon.LogLevel.INFO);
    }

    onError(errorCode: number, errorMsg: string) {
        this.logger.error("Error " + errorCode + ": " + errorMsg, "#c20");
    }

    onStateChange(state: number) {
        const LBC = Photon.LoadBalancing.LoadBalancingClient;
        var stateText = document.getElementById("info");
        stateText.textContent = LBC.StateToName(this.state());
        switch (state) {
            case LBC.State.JoinedLobby:
                this.joinRandomOrCreateRoom({}, "PhotonVoice");
        }
    }

    start() {
        this.connectToRegionMaster(DemoRegion || "EU");

        // User action on a new remote voice in the room. Creates decoder, player and a cleanup procedure to be called on the remote voice removal.
        const remoteVoiceAction = (playerId: number, voiceId: number, voiceInfo: Photon.Voice.VoiceInfo) => {
            if (voiceInfo.codec == Photon.Voice.Codec.AUDIO_OPUS) {
                return this.handleRemoteVoiceAudio(voiceInfo, 200);
            } else {
                const videoElement = document.createElement("canvas");
                document.getElementById("remotevideo").appendChild(videoElement);
                return this.handleRemoteVoiceVideo(voiceInfo, videoElement);
            }
        };
        this.voiceClient.setOnRemoteVoiceInfoAction(remoteVoiceAction);

        const micInfo = Photon.Voice.createOpusVoiceInfo(/* voice (Opus) sample rate*/ 48000, /* channels */ 1, /* frameSize */ 60000, /* bitrate */ 30000);
        const micSource = Photon.Voice.createMicrophone("", micInfo);
        const micVoice = this.voiceClient.createLocalVoiceAudioFromSource(micInfo, micSource);

        const videoElement = document.createElement("video");
        videoElement.className = 'localvideo';
        document.getElementById("localvideo").appendChild(videoElement);

        const videoInfo = Photon.Voice.createVideoVoiceInfo(Photon.Voice.Codec.VIDEO_H264, 400000, 720, 480, 30, 30);
        const encoder = Photon.Voice.createCameraEncoder("", videoInfo, videoElement); // encoder is owned by LocalVoice
        const videoVoice = this.voiceClient.createLocalVoice(videoInfo, encoder);
        videoVoice.setFragment(true);
    }
}

Photon.setOnLoad(() =>
    window.onload = () => new Demo().start()
);
