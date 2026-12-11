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
var DemoNameServer = this["AppInfo"] && this["AppInfo"]["NameServer"];
var DemoRegion = this["AppInfo"] && this["AppInfo"]["Region"];
var DemoRoomTTL = 0;
var DemoPlayerTTL = 5000;
var buttonEl = function (id) { return document.getElementById(id); };
var inputEl = function (id) { return document.getElementById(id); };
var selectEl = function (id) { return document.getElementById(id); };
var Demo = /** @class */ (function (_super) {
    __extends(Demo, _super);
    function Demo() {
        var _this = _super.call(this, DemoWss ? Photon.ConnectionProtocol.Wss : Photon.ConnectionProtocol.Ws, DemoAppId, DemoAppVersion) || this;
        _this.logger = new Photon.Logger("Demo:");
        _this.myCamera = new MyCamera(_this, selectEl("camerasel"), selectEl("cameracodec"), inputEl("cameraecho"));
        _this.myCameraLow = new MyCamera(_this, selectEl("camerasel"), selectEl("cameralowcodec"), inputEl("cameralowecho"), true);
        _this.myScreen = new MyScreen(_this, null, selectEl("screencodec"), inputEl("screenecho"));
        _this.logger.info("Photon Version: " + Photon.Version + (Photon.IsEmscriptenBuild ? "-em" : ""));
        _this.output(_this.logger.format("Init", _this.getNameServerAddress(), DemoAppId, DemoAppVersion));
        _this.logger.info("Init", _this.getNameServerAddress(), DemoAppId, DemoAppVersion);
        // LoadBalancing logging
        _this.setLogLevel(Photon.LogLevel.INFO);
        // Voice logging
        // Photon.Voice.setLogFunc((level, msg) => console.log(new Date().toISOString() + " " + Photon.LogLevel[level] + " " + msg));
        Photon.Voice.setLogLevel(Photon.LogLevel.INFO);
        return _this;
    }
    Demo.prototype.onError = function (errorCode, errorMsg) {
        this.output("Error " + errorCode + ": " + errorMsg, "#c20");
    };
    Demo.prototype.onStateChange = function (state) {
        this.updateInfo();
        this.updateRoomButtons();
    };
    Demo.prototype.updateInfo = function () {
        var LBC = Photon.LoadBalancing.LoadBalancingClient;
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
    };
    Demo.prototype.output = function (str, color) {
        if (color === void 0) { color = null; }
        var log = document.getElementById("output");
        if (color) {
            str = "<FONT COLOR='" + color + "'>" + str + "</FONT>";
        }
        log.innerHTML = str;
    };
    Demo.prototype.onRoomListUpdate = function (rooms, roomsUpdated, roomsAdded, roomsRemoved) {
        this.logger.info("Demo: onRoomListUpdate", rooms, roomsUpdated, roomsAdded, roomsRemoved);
        this.output("Rooms update: " + roomsUpdated.length + " updated, " + roomsAdded.length + " added, " + roomsRemoved.length + " removed");
        this.onRoomList(rooms);
        this.updateRoomButtons(); // join btn state can be changed
    };
    Demo.prototype.onRoomList = function (rooms) {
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
        menu.selectedIndex = selectedIndex;
        this.output("Rooms total: " + rooms.length);
        this.updateRoomButtons();
    };
    Demo.prototype.onJoinRoom = function () {
        this.output("Game " + this.myRoom().name + " joined");
        this.updateInfo();
    };
    Demo.prototype.onActorJoin = function (actor) {
        this.output("Player " + actor.actorNr + " joined");
        this.updateInfo();
    };
    Demo.prototype.onActorLeave = function (actor) {
        this.output("Player " + actor.actorNr + " left");
        this.updateInfo();
    };
    Demo.prototype.setupUI = function () {
        var _this = this;
        this.logger.info("Setting up UI.");
        buttonEl("joingamebtn").onclick = function (ev) {
            var menu = selectEl("gamelist");
            var gameId = menu.children[menu.selectedIndex].textContent;
            _this.output("Join room " + gameId);
            _this.joinRoom(gameId);
            return false;
        };
        buttonEl("joinorcreategamebtn").onclick = function (ev) {
            var gameId = inputEl("newgamename");
            _this.output("Join or crate room " + gameId.value);
            _this.joinRoom(gameId.value.length > 0 ? gameId.value : undefined, { createIfNotExists: true }, { roomTTL: DemoRoomTTL, playerTTL: DemoPlayerTTL });
            return false;
        };
        buttonEl("joinrandomgamebtn").onclick = function (ev) {
            _this.output("Random Game or Create...");
            var name = inputEl("newgamename");
            _this.joinRandomOrCreateRoom({}, name.value.length > 0 ? name.value : undefined);
            return false;
        };
        buttonEl("newgamebtn").onclick = function (ev) {
            var name = inputEl("newgamename");
            _this.output("New room " + name.value);
            _this.createRoom(name.value.length > 0 ? name.value : "", { roomTTL: DemoRoomTTL, playerTTL: DemoPlayerTTL });
            return false;
        };
        buttonEl("leavebtn").onclick = function (ev) {
            _this.leaveRoom();
            return false;
        };
        buttonEl("disconnectbtn").onclick = function (ev) { return _this.disconnect(); };
        buttonEl("remasterbtn").onclick = function (ev) { return _this.reconnectToMaster(); };
        buttonEl("regamebtn").onclick = function (ev) { return _this.reconnectAndRejoin(); };
        inputEl("mic").onclick = function (ev) { return _this.toggleMic(ev.target["checked"]); };
        inputEl("tone").onclick = function (ev) { return _this.toggleTone(ev.target["checked"]); };
        inputEl("camera").onclick = function (ev) { return _this.myCamera.toggle(ev.target["checked"]); };
        inputEl("cameralow").onclick = function (ev) { return _this.myCameraLow.toggle(ev.target["checked"]); };
        inputEl("screen").onclick = function (ev) { return _this.myScreen.toggle(ev.target["checked"]); };
        inputEl("micecho").onclick = function (ev) { return _this.micVoice && _this.micVoice.setDebugEchoMode(inputEl("micecho").checked); };
        inputEl("toneecho").onclick = function (ev) { return _this.toneVoice && _this.toneVoice.setDebugEchoMode(inputEl("toneecho").checked); };
        inputEl("cameraecho").onclick = function (ev) { return _this.updateEchoDebugMode(); };
        inputEl("cameralowecho").onclick = function (ev) { return _this.updateEchoDebugMode(); };
        inputEl("screenecho").onclick = function (ev) { return _this.updateEchoDebugMode(); };
        this.updateRoomButtons();
    };
    Demo.prototype.updateRoomButtons = function () {
        buttonEl("newgamebtn").disabled = !this.isInLobby();
        buttonEl("joingamebtn").disabled = !(this.isInLobby() && this.availableRooms().length > 0);
        buttonEl("joinorcreategamebtn").disabled = !this.isInLobby();
        buttonEl("joinrandomgamebtn").disabled = !this.isInLobby();
        buttonEl("leavebtn").disabled = !this.isJoinedToRoom();
        var state = this.state();
        var State = Photon.LoadBalancing.LoadBalancingClient.State;
        buttonEl("remasterbtn").disabled = state != State.Disconnected && state != State.Error;
        buttonEl("regamebtn").disabled = state != State.Disconnected && state != State.Error;
    };
    Demo.prototype.toggleMic = function (on) {
        if (on) {
            if (!this.micVoice) {
                var sel = selectEl("micsel");
                var micInfo = Photon.Voice.createOpusVoiceInfo(/* voice (Opus) sample rate*/ 48000, /* channels */ 1, /* frameSize */ 60000, /* bitrate */ 30000);
                this.micSource = Photon.Voice.createMicrophone(sel && sel.selectedIndex >= 0 ? sel.item(sel.selectedIndex).id : "", micInfo);
                this.micVoice = this.voiceClient.createLocalVoiceAudioFromSource(micInfo, this.micSource);
                this.updateEchoDebugMode();
            }
        }
        else {
            if (this.micVoice) {
                Photon.Voice.dispose(this.micSource);
                Photon.Voice.dispose(this.micVoice); // cleans up the js adapter
                this.micVoice = null;
            }
        }
    };
    Demo.prototype.toggleTone = function (on) {
        var _this = this;
        if (on) {
            if (!this.toneVoice) {
                var sourceSampleRate = 24000; // sample rate of data produced by the source
                var sourceChannels = 1;
                var toneFreq = 220;
                var loop_1 = new Float32Array(sourceSampleRate / toneFreq);
                for (var i = 0; i < loop_1.length; i++) {
                    loop_1[i] = 0.5 * Math.sin(2 * Math.PI * i / loop_1.length);
                }
                var interval = 100; // ms
                var stepLoop_1 = 1000;
                var stepInterval_1 = interval * toneFreq;
                var d_1 = 0;
                clearInterval(this.toneVoiceTimer);
                this.toneVoiceTimer = setInterval(function () {
                    d_1 -= stepInterval_1;
                    while (d_1 < 0) {
                        _this.toneVoice.pushData(loop_1);
                        d_1 += stepLoop_1;
                    }
                }, interval);
                var voiceInfo = Photon.Voice.createOpusVoiceInfo(/* voice (Opus) sample rate*/ 48000, sourceChannels, /* frameSize */ 60000, /* bitrate */ 30000);
                this.toneVoice = this.voiceClient.createLocalVoiceAudio(voiceInfo, sourceSampleRate, sourceChannels);
                this.updateEchoDebugMode();
            }
        }
        else {
            if (this.toneVoice) {
                clearInterval(this.toneVoiceTimer);
                Photon.Voice.dispose(this.toneVoice); // cleans up the js adapter
                this.toneVoice = null;
            }
        }
    };
    Demo.prototype.resetMic = function (self) {
        if (inputEl("mic").checked) {
            self.toggleMic(false);
            self.toggleMic(true);
        }
    };
    Demo.prototype.resetCamera = function (self) {
        if (inputEl("camera").checked) {
            self.myCamera.off();
            self.myCamera.on();
        }
        if (inputEl("cameralow").checked) {
            self.myCameraLow.off();
            self.myCameraLow.on();
        }
    };
    Demo.prototype.updateEchoDebugMode = function () {
        this.micVoice && this.micVoice.setDebugEchoMode(inputEl("micecho").checked);
        this.toneVoice && this.toneVoice.setDebugEchoMode(inputEl("toneecho").checked);
        this.myCamera.updateEchoDebugMode();
        this.myCameraLow.updateEchoDebugMode();
        this.myScreen.updateEchoDebugMode();
    };
    Demo.prototype.listDevices = function (audioCallback, videoCallback) {
        if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia && navigator.mediaDevices.enumerateDevices) {
            navigator.mediaDevices.enumerateDevices().then(function (devices) {
                if (audioCallback) {
                    audioCallback(devices.filter(function (d) { return d.kind == "audioinput"; }));
                }
                if (videoCallback) {
                    videoCallback(devices.filter(function (d) { return d.kind == "videoinput"; }));
                }
            });
        }
    };
    Demo.prototype.updateDeviceLists = function () {
        var _this = this;
        var upd = function (selectId, devices) {
            var menu = selectEl(selectId);
            var selectedId = menu.selectedIndex < 0 ? "" : menu.options[menu.selectedIndex].id;
            var selectedIndex = 0;
            while (menu.firstChild) {
                menu.removeChild(menu.firstChild);
            }
            var item = document.createElement("option");
            item.id = "";
            item.textContent = "[Default]";
            menu.appendChild(item);
            devices.forEach(function (x) {
                var item = document.createElement("option");
                item.id = x.deviceId;
                item.textContent = x.label;
                menu.appendChild(item);
                if (selectedId == item.id) {
                    selectedIndex = item.index;
                }
            });
            menu.selectedIndex = selectedIndex;
            return menu;
        };
        this.listDevices(function (devices) { return upd("micsel", devices).onchange = function () { return _this.resetMic(_this); }; }, function (devices) { return upd("camerasel", devices).onchange = function () { return _this.resetCamera(_this); }; });
    };
    Demo.prototype.start = function () {
        this.setupUI();
        this.updateDeviceLists();
        if (DemoNameServer) {
            this.setNameServerAddress(DemoNameServer);
        }
        this.connectToRegionMaster(DemoRegion || "EU");
        // User action on a new remote voice in the room. Creates decoder, player and a cleanup procedure to be called on the remote voice removal.
        var remoteVoiceAction = function (playerId, voiceId, i) {
            if (i.codec == Photon.Voice.Codec.AUDIO_OPUS) {
                var player_1 = Photon.Voice.createAudioPlayer(i, 200);
                var playerTimer_1 = setInterval(function () { return player_1.service(); }, 20);
                var decoder = Photon.Voice.createAudioDecoder(function (frame) { return player_1.input(frame); });
                var text_1 = document.createElement("div");
                document.getElementById("remotestreams").appendChild(text_1);
                text_1.textContent = "\uD83D\uDD6A pl#" + playerId + " v#" + voiceId + ": " + Photon.Voice.Codec[i.codec] + " " + i.samplingRate + "Hz " + i.channels + "ch " + i.bitrate / 1000 + "Kbps " + i.frameDurationUs / 1000 + "ms";
                // decoder is owned by the remote voice, don't dispose it
                // player is a Voice object
                var onRemove = function () {
                    clearInterval(playerTimer_1);
                    Photon.Voice.dispose(player_1);
                    text_1.remove();
                };
                return Photon.Voice.createRemoteVoiceOptions(decoder, onRemove);
            }
            else {
                var video = document.createElement("canvas");
                var text = document.createElement("div");
                text.style.position = "absolute";
                text.style.top = "0";
                var div_1 = document.createElement("div");
                div_1.style.position = "relative";
                div_1.appendChild(video);
                div_1.appendChild(text);
                document.getElementById("remotestreams").appendChild(div_1);
                var b = i.bitrate;
                text.textContent = "\u239A pl#" + playerId + " v#" + voiceId + ": " + Photon.Voice.Codec[i.codec] + " " + i.width + "x" + i.height + " " + (b < 100000 ? b / 1000 + "Kbps " : b / 1000000 + "Mbps ") + i.fps + "fps/" + i.keyFrameInt;
                var renderer_1 = Photon.Voice.createCanvasRenderer(video);
                var decoder = Photon.Voice.createVideoDecoder(i, function (f) { return renderer_1.draw(f); });
                // decoder is owned by the remote voice, renderer is a js object, don't dispose them
                var onRemove = function () { return div_1.remove(); };
                return Photon.Voice.createRemoteVoiceOptions(decoder, onRemove);
            }
        };
        this.voiceClient.setOnRemoteVoiceInfoAction(remoteVoiceAction);
    };
    return Demo;
}(Photon.Voice.LoadBalancingVoiceClient));
var VideoStream = /** @class */ (function () {
    function VideoStream(demo, selectEl, codecEl, echoEl) {
        var _this = this;
        this.demo = demo;
        this.selectEl = selectEl;
        this.codecEl = codecEl;
        this.echoEl = echoEl;
        this.toggle = function (on) { return on ? _this.on() : _this.off(); };
        var vcs = [Photon.Voice.Codec.VIDEO_H264, Photon.Voice.Codec.VIDEO_VP8, Photon.Voice.Codec.VIDEO_VP9, Photon.Voice.Codec.VIDEO_AV1, Photon.Voice.Codec.VIDEO_H265];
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
        codecEl.onchange = function () {
            if (_this.voice) {
                _this.off();
                _this.on();
            }
        };
    }
    VideoStream.prototype.on = function () {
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
    };
    VideoStream.prototype.off = function () {
        if (this.voice) {
            Photon.Voice.dispose(this.voice);
            this.voice = null;
            this.videoElement.remove();
        }
    };
    VideoStream.prototype.updateEchoDebugMode = function () {
        this.voice && this.voice.setDebugEchoMode(this.echoEl.checked);
    };
    return VideoStream;
}());
var MyCamera = /** @class */ (function (_super) {
    __extends(MyCamera, _super);
    function MyCamera(demo, selectId, codecEl, echoId, lowQuality) {
        if (lowQuality === void 0) { lowQuality = false; }
        var _this = _super.call(this, demo, selectId, codecEl, echoId) || this;
        _this.lowQuality = lowQuality;
        return _this;
    }
    ;
    MyCamera.prototype.createLocalVoice = function (voiceClient, codec, device) {
        if (device === void 0) { device = ""; }
        var voiceInfo = Photon.Voice.createVideoVoiceInfo(codec, this.lowQuality ? 4000 : 400000, 720, 480, 30, 30);
        var encoder = Photon.Voice.createCameraEncoder(device, voiceInfo, this.videoElement); // encoder is owned by LocalVoice
        return voiceClient.createLocalVoice(voiceInfo, encoder);
    };
    return MyCamera;
}(VideoStream));
;
var MyScreen = /** @class */ (function (_super) {
    __extends(MyScreen, _super);
    function MyScreen() {
        return _super !== null && _super.apply(this, arguments) || this;
    }
    MyScreen.prototype.createLocalVoice = function (voiceClient, codec) {
        var voiceInfo = Photon.Voice.createVideoVoiceInfo(codec, 400000, 720, 480, 30, 30);
        var encoder = Photon.Voice.createScreenShareEncoder(voiceInfo, this.videoElement); // encoder is owned by LocalVoice
        return voiceClient.createLocalVoice(voiceInfo, encoder);
    };
    return MyScreen;
}(VideoStream));
;
Photon.setOnLoad(function () {
    return window.onload = function () { return new Demo().start(); };
});
