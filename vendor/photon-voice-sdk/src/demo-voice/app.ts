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
const DemoNameServer = this["AppInfo"] && this["AppInfo"]["NameServer"];
const DemoRegion = this["AppInfo"] && this["AppInfo"]["Region"];

const DemoRoomTTL = 0;
const DemoPlayerTTL = 5000;

const buttonEl = (id: string) => <HTMLButtonElement>document.getElementById(id);
const inputEl = (id: string) => <HTMLInputElement>document.getElementById(id);
const selectEl = (id: string) => <HTMLSelectElement>document.getElementById(id);

class Demo extends Photon.Voice.LoadBalancingVoiceClient {
    logger = new Photon.Logger("Demo:");

    constructor() {
        super(DemoWss ? Photon.ConnectionProtocol.Wss : Photon.ConnectionProtocol.Ws, DemoAppId, DemoAppVersion);

        this.logger.info("Photon Version: " + Photon.Version + (Photon.IsEmscriptenBuild ? "-em" : ""));

        this.output(this.logger.format("Init", this.getNameServerAddress(), DemoAppId, DemoAppVersion));
        this.logger.info("Init", this.getNameServerAddress(), DemoAppId, DemoAppVersion);
        // LoadBalancing logging
        this.setLogLevel(Photon.LogLevel.INFO);
        // Voice logging
        // Photon.Voice.setLogFunc((level, msg) => console.log(new Date().toISOString() + " " + Photon.LogLevel[level] + " " + msg));
        Photon.Voice.setLogLevel(Photon.LogLevel.INFO);
    }

    onError(errorCode: number, errorMsg: string) {
        this.output("Error " + errorCode + ": " + errorMsg, "#c20");
    }

    onStateChange(state: number) {
        this.updateInfo();
        this.updateRoomButtons();
    }

    updateInfo() {
        const LBC = Photon.LoadBalancing.LoadBalancingClient;
        var stateText = document.getElementById("info");
        stateText.textContent = LBC.StateToName(this.state());
        if (this.state() == LBC.State.Joined) {
            var r = this.myRoom();
            stateText.textContent += " room: " + r.name;
            stateText.textContent += " users: ";
            for (var nr in this.myRoomActors()) {
                var a = this.myRoomActors()[nr];
                stateText.textContent += " " + a.name + "/" + nr;
            }
        }
    }

    output(str: string, color: string = null) {
        const log = document.getElementById("output");
        if (color) {
            str = "<FONT COLOR='" + color + "'>" + str + "</FONT>";
        }
        log.innerHTML = str;
    }

    onRoomListUpdate(rooms: Photon.LoadBalancing.Room[], roomsUpdated: Photon.LoadBalancing.Room[], roomsAdded: Photon.LoadBalancing.Room[], roomsRemoved: Photon.LoadBalancing.Room[]) {
        this.logger.info("Demo: onRoomListUpdate", rooms, roomsUpdated, roomsAdded, roomsRemoved);
        this.output("Rooms update: " + roomsUpdated.length + " updated, " + roomsAdded.length + " added, " + roomsRemoved.length + " removed");
        this.onRoomList(rooms);
        this.updateRoomButtons(); // join btn state can be changed
    }

    onRoomList(rooms: Photon.LoadBalancing.Room[]) {
        var menu = document.getElementById("gamelist");
        while (menu.firstChild) {
            menu.removeChild(menu.firstChild);
        }
        var selectedIndex = 0;
        for (var i = 0; i < rooms.length; ++i) {
            var r = rooms[i];
            var item = document.createElement("option");
            item.attributes["value"] = r.name;
            item.textContent = r.name;
            menu.appendChild(item);
            if (this.myRoom().name == r.name) {
                selectedIndex = i;
            }
        }
        (<HTMLSelectElement>menu).selectedIndex = selectedIndex;
        this.output("Rooms total: " + rooms.length);
        this.updateRoomButtons();
    }

    onJoinRoom() {
        this.output("Game " + this.myRoom().name + " joined");
        this.updateInfo();
    }

    onActorJoin(actor: Photon.LoadBalancing.Actor) {
        this.output("Player " + actor.actorNr + " joined");
        this.updateInfo();
    }

    onActorLeave(actor: Photon.LoadBalancing.Actor) {
        this.output("Player " + actor.actorNr + " left");
        this.updateInfo();
    }

    setupUI() {
        this.logger.info("Setting up UI.");

        buttonEl("joingamebtn").onclick = (ev) => {
            var menu = selectEl("gamelist");
            var gameId = menu.children[menu.selectedIndex].textContent;
            this.output("Join room " + gameId);
            this.joinRoom(gameId);
            return false;
        }

        buttonEl("joinorcreategamebtn").onclick = (ev) => {
            var gameId = inputEl("newgamename");
            this.output("Join or crate room " + gameId.value);
            this.joinRoom(gameId.value.length > 0 ? gameId.value : undefined, { createIfNotExists: true }, { roomTTL: DemoRoomTTL, playerTTL: DemoPlayerTTL });
            return false;
        }

        buttonEl("joinrandomgamebtn").onclick = (ev) => {
            this.output("Random Game or Create...");
            var name = inputEl("newgamename");
            this.joinRandomOrCreateRoom({}, name.value.length > 0 ? name.value : undefined);
            return false;
        }

        buttonEl("newgamebtn").onclick = (ev) => {
            var name = inputEl("newgamename");
            this.output("New room " + name.value);
            this.createRoom(name.value.length > 0 ? name.value : "", { roomTTL: DemoRoomTTL, playerTTL: DemoPlayerTTL });
            return false;
        }

        buttonEl("leavebtn").onclick = (ev) => {
            this.leaveRoom();
            return false;
        }

        buttonEl("disconnectbtn").onclick = (ev) => this.disconnect();
        buttonEl("remasterbtn").onclick = (ev) => this.reconnectToMaster();
        buttonEl("regamebtn").onclick = (ev) => this.reconnectAndRejoin();

        inputEl("mic").onclick = (ev) => this.toggleMic(ev.target["checked"]);
        inputEl("tone").onclick = (ev) => this.toggleTone(ev.target["checked"]);
        inputEl("camera").onclick = (ev) => this.myCamera.toggle(ev.target["checked"]);
        inputEl("cameralow").onclick = (ev) => this.myCameraLow.toggle(ev.target["checked"]);
        inputEl("screen").onclick = (ev) => this.myScreen.toggle(ev.target["checked"]);

        inputEl("micecho").onclick = (ev) => this.micVoice && this.micVoice.setDebugEchoMode(inputEl("micecho").checked);
        inputEl("toneecho").onclick = (ev) => this.toneVoice && this.toneVoice.setDebugEchoMode(inputEl("toneecho").checked)
        inputEl("cameraecho").onclick = (ev) => this.updateEchoDebugMode();
        inputEl("cameralowecho").onclick = (ev) => this.updateEchoDebugMode();
        inputEl("screenecho").onclick = (ev) => this.updateEchoDebugMode();

        this.updateRoomButtons();
    }

    private updateRoomButtons() {
        buttonEl("newgamebtn").disabled = !this.isInLobby();
        buttonEl("joingamebtn").disabled = !(this.isInLobby() && this.availableRooms().length > 0);
        buttonEl("joinorcreategamebtn").disabled = !this.isInLobby();
        buttonEl("joinrandomgamebtn").disabled = !this.isInLobby();
        buttonEl("leavebtn").disabled = !this.isJoinedToRoom();
        const state = this.state();
        const State = Photon.LoadBalancing.LoadBalancingClient.State;
        buttonEl("remasterbtn").disabled = state != State.Disconnected && state != State.Error;
        buttonEl("regamebtn").disabled = state != State.Disconnected && state != State.Error;
    }

    private micSource: Photon.Voice.AudioSource;
    private micVoice: Photon.Voice.LocalVoiceAudio;
    private toneVoice: Photon.Voice.LocalVoiceAudio;
    private toneVoiceTimer: number; // required to update the tone source

    private myCamera = new MyCamera(this, selectEl("camerasel"), selectEl("cameracodec"), inputEl("cameraecho"));
    private myCameraLow = new MyCamera(this, selectEl("camerasel"), selectEl("cameralowcodec"), inputEl("cameralowecho"), true);
    private myScreen = new MyScreen(this, null, selectEl("screencodec"), inputEl("screenecho"));

    public toggleMic(on: boolean) {
        if (on) {
            if (!this.micVoice) {
                const sel = selectEl("micsel");
                const micInfo = Photon.Voice.createOpusVoiceInfo(/* voice (Opus) sample rate*/ 48000, /* channels */ 1, /* frameSize */ 60000, /* bitrate */ 30000);
                this.micSource = Photon.Voice.createMicrophone(sel && sel.selectedIndex >= 0 ? sel.item(sel.selectedIndex).id : "", micInfo);
                this.micVoice = this.voiceClient.createLocalVoiceAudioFromSource(micInfo, this.micSource);
                this.updateEchoDebugMode();
            }
        } else {
            if (this.micVoice) {
                Photon.Voice.dispose(this.micSource);
                Photon.Voice.dispose(this.micVoice); // cleans up the js adapter
                this.micVoice = null;
            }
        }
    }

    public toggleTone(on: boolean) {
        if (on) {
            if (!this.toneVoice) {
                const sourceSampleRate = 24000; // sample rate of data produced by the source
                const sourceChannels = 1;
                const toneFreq = 220;
                const loop = new Float32Array(sourceSampleRate / toneFreq);
                for (let i = 0; i < loop.length; i++) {
                    loop[i] = 0.5 * Math.sin(2 * Math.PI * i / loop.length);
                }
                const interval = 100; // ms
                const stepLoop = 1000;
                const stepInterval = interval * toneFreq;
                let d = 0;
                clearInterval(this.toneVoiceTimer);
                this.toneVoiceTimer = setInterval(() => {
                    d -= stepInterval;
                    while (d < 0) {
                        this.toneVoice.pushData(loop);
                        d += stepLoop;
                    }
                }, interval);

                const voiceInfo = Photon.Voice.createOpusVoiceInfo(/* voice (Opus) sample rate*/ 48000, sourceChannels, /* frameSize */ 60000, /* bitrate */ 30000);
                this.toneVoice = this.voiceClient.createLocalVoiceAudio(voiceInfo, sourceSampleRate, sourceChannels);
                this.updateEchoDebugMode();
            }
        } else {
            if (this.toneVoice) {
                clearInterval(this.toneVoiceTimer);
                Photon.Voice.dispose(this.toneVoice); // cleans up the js adapter
                this.toneVoice = null;
            }
        }
    }

    public resetMic(self: Demo) {
        if (inputEl("mic").checked) {
            self.toggleMic(false);
            self.toggleMic(true);
        }
    }

    public resetCamera(self: Demo) {
        if (inputEl("camera").checked) {
            self.myCamera.off();
            self.myCamera.on();
        }
        if (inputEl("cameralow").checked) {
            self.myCameraLow.off();
            self.myCameraLow.on();
        }
    }

    public updateEchoDebugMode() {
        this.micVoice && this.micVoice.setDebugEchoMode(inputEl("micecho").checked);
        this.toneVoice && this.toneVoice.setDebugEchoMode(inputEl("toneecho").checked);
        this.myCamera.updateEchoDebugMode();
        this.myCameraLow.updateEchoDebugMode();
        this.myScreen.updateEchoDebugMode();
    }

    listDevices(audioCallback, videoCallback) {
        if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia && navigator.mediaDevices.enumerateDevices) {
            navigator.mediaDevices.enumerateDevices().then(devices => {
                if (audioCallback) {
                    audioCallback(devices.filter(d => d.kind == "audioinput"));
                }
                if (videoCallback) {
                    videoCallback(devices.filter(d => d.kind == "videoinput"));
                }
            });
        }
    }

    updateDeviceLists() {
        const upd = (selectId: string, devices: { deviceId: string, label: string }[]) => {
            const menu = selectEl(selectId);
            const selectedId = menu.selectedIndex < 0 ? "" : menu.options[menu.selectedIndex].id;
            let selectedIndex = 0;
            while (menu.firstChild) {
                menu.removeChild(menu.firstChild);
            }
            const item = document.createElement("option");
            item.id = "";
            item.textContent = "[Default]";
            menu.appendChild(item);

            devices.forEach(x => {
                const item = document.createElement("option");
                item.id = x.deviceId;
                item.textContent = x.label;
                menu.appendChild(item);
                if (selectedId == item.id) {
                    selectedIndex = item.index;
                }
            });

            menu.selectedIndex = selectedIndex;

            return menu;
        }
        this.listDevices(devices => upd("micsel", devices).onchange = () => this.resetMic(this), devices => upd("camerasel", devices).onchange = () => this.resetCamera(this));
    }

    start() {
        this.setupUI();
        this.updateDeviceLists();
        if (DemoNameServer) {
            this.setNameServerAddress(DemoNameServer);
        }
        this.connectToRegionMaster(DemoRegion || "EU");

        // User action on a new remote voice in the room. Creates decoder, player and a cleanup procedure to be called on the remote voice removal.
        const remoteVoiceAction = (playerId: number, voiceId: number, i: Photon.Voice.VoiceInfo) => {
            if (i.codec == Photon.Voice.Codec.AUDIO_OPUS) {
                const player = Photon.Voice.createAudioPlayer(i, 200);
                const playerTimer = setInterval(() => player.service(), 20);
                const decoder = Photon.Voice.createAudioDecoder(frame => player.input(frame));
                const text = document.createElement("div");
                document.getElementById("remotestreams").appendChild(text);
                text.textContent = "\u{1F56A} pl#" + playerId + " v#" + voiceId + ": " + Photon.Voice.Codec[i.codec] + " " + i.samplingRate + "Hz " + i.channels + "ch " + i.bitrate / 1000 + "Kbps " + i.frameDurationUs / 1000 + "ms";
                // decoder is owned by the remote voice, don't dispose it
                // player is a Voice object
                const onRemove = () => {
                    clearInterval(playerTimer);
                    Photon.Voice.dispose(player);
                    text.remove();
                };
                return Photon.Voice.createRemoteVoiceOptions(decoder, onRemove);
            } else {
                const video = document.createElement("canvas");
                const text = document.createElement("div");
                text.style.position = "absolute";
                text.style.top = "0";
                const div = document.createElement("div");
                div.style.position = "relative";
                div.appendChild(video);
                div.appendChild(text);
                document.getElementById("remotestreams").appendChild(div);
                const b = i.bitrate;
                text.textContent = "\u{239A} pl#" + playerId + " v#" + voiceId + ": " + Photon.Voice.Codec[i.codec] + " " + i.width + "x" + i.height + " " + (b < 100000 ? b / 1000 + "Kbps " : b / 1000000 + "Mbps ") + i.fps + "fps/" + i.keyFrameInt;
                const renderer = Photon.Voice.createCanvasRenderer(video);
                const decoder = Photon.Voice.createVideoDecoder(i, f => renderer.draw(f));
                // decoder is owned by the remote voice, renderer is a js object, don't dispose them
                const onRemove = () => div.remove();
                return Photon.Voice.createRemoteVoiceOptions(decoder, onRemove);
            }
        };

        this.voiceClient.setOnRemoteVoiceInfoAction(remoteVoiceAction);
    }
}

class VideoStream {

    private voice: Photon.Voice.LocalVoice;
    public videoElement: HTMLVideoElement;

    constructor(private demo: Demo, private selectEl: HTMLSelectElement, private codecEl: HTMLSelectElement, private echoEl: HTMLInputElement) {
        const vcs = [Photon.Voice.Codec.VIDEO_H264, Photon.Voice.Codec.VIDEO_VP8, Photon.Voice.Codec.VIDEO_VP9, Photon.Voice.Codec.VIDEO_AV1, Photon.Voice.Codec.VIDEO_H265];
        while (codecEl.firstChild) {
            codecEl.removeChild(codecEl.firstChild);
        }
        for (var i = 0; i < vcs.length; ++i) {
            var c = vcs[i];
            var item = document.createElement("option");
            item.id = "" + c;
            item.textContent = Photon.Voice.Codec[c].replace("VIDEO_", "");
            codecEl.appendChild(item);
        }
        codecEl.onchange = () => {
            if (this.voice) {
                this.off();
                this.on();
            }
        };
    }

    public createLocalVoice?(voiceClient: Photon.Voice.VoiceClient, codec: Photon.Voice.Codec, device?: string): Photon.Voice.LocalVoice;

    public toggle = on => on ? this.on() : this.off();

    public on() {
        if (!this.voice) {
            if (this.videoElement) {
                this.videoElement.remove();
                this.videoElement = null;
            }

            this.videoElement = document.createElement("video");
            this.videoElement.className = 'localvideo';
            document.getElementById("localvideo").appendChild(this.videoElement);

            this.voice = this.createLocalVoice(this.demo.voiceClient, parseInt(this.codecEl.item(this.codecEl.selectedIndex).id), this.selectEl && this.selectEl.selectedIndex >= 0 ? this.selectEl.item(this.selectEl.selectedIndex).id : "");
            this.voice.setFragment(true);
            this.updateEchoDebugMode();
        }
    }

    public off() {
        if (this.voice) {
            Photon.Voice.dispose(this.voice);
            this.voice = null;
            this.videoElement.remove();
        }
    }

    public updateEchoDebugMode() {
        this.voice && this.voice.setDebugEchoMode(this.echoEl.checked);
    }
}

class MyCamera extends VideoStream {
    public constructor(demo: Demo, selectId: HTMLSelectElement, codecEl: HTMLSelectElement, echoId: HTMLInputElement, protected lowQuality: boolean = false) { super(demo, selectId, codecEl, echoId); };
    public createLocalVoice(voiceClient: Photon.Voice.VoiceClient, codec: Photon.Voice.Codec, device: string = ""): Photon.Voice.LocalVoice {
        const voiceInfo = Photon.Voice.createVideoVoiceInfo(codec, this.lowQuality ? 4000 : 400000, 720, 480, 30, 30);
        const encoder = Photon.Voice.createCameraEncoder(device, voiceInfo, this.videoElement); // encoder is owned by LocalVoice
        return voiceClient.createLocalVoice(voiceInfo, encoder);
    }
};

class MyScreen extends VideoStream {
    public createLocalVoice(voiceClient: Photon.Voice.VoiceClient, codec: Photon.Voice.Codec): Photon.Voice.LocalVoice {
        const voiceInfo = Photon.Voice.createVideoVoiceInfo(codec, 400000, 720, 480, 30, 30);
        const encoder = Photon.Voice.createScreenShareEncoder(voiceInfo, this.videoElement); // encoder is owned by LocalVoice
        return voiceClient.createLocalVoice(voiceInfo, encoder);
    }
};


Photon.setOnLoad(() =>
    window.onload = () => new Demo().start()
);
