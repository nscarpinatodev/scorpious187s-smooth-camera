import { killCustomWheel, setupCustomMouseWheel } from "./mouseWheel";
import {
    killCustomPan,
    patchCanvasPanToDetectExternal,
    setupCanvasResetOrigin,
    setupCustomDragRightMove,
} from "./rightClick";
import { registerSettings } from "./settings/_registerSettings";
import { isSmoothCameraEnabled } from "./settings/enableSmoothCamera";

Hooks.on("init", () => {
    registerSettings();
});

Hooks.on("canvasInit", (c: Canvas) => {
    if (isSmoothCameraEnabled()) setupCustomDragRightMove(c);
});

Hooks.once("canvasReady", () => {
    if (isSmoothCameraEnabled()) setupCanvasResetOrigin();
});

// Never let an animation outlive the scene it was started on: canvas.pan
// throws once the scene is gone, which would repeat on every ticker frame.
Hooks.on("canvasTearDown", () => {
    killCustomPan();
    killCustomWheel();
});

Hooks.once("ready", () => {
    if (!isSmoothCameraEnabled()) return;

    globalThis.smoothCamera = {
        killCustomPan,
        killCustomWheel,
    };

    setupCustomMouseWheel();
    patchCanvasPanToDetectExternal();
});
