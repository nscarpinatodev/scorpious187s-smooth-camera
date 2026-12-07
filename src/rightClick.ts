import { killCustomWheel } from "./mouseWheel";
import { getCameraPanSpeed } from "./settings/cameraPanSpeed";

let _tickerCallback: ((deltaFrame: number) => void) | null = null;
let _targetPos: { x: number; y: number } | null = null;
let _lastMousePos: { x: number; y: number } | undefined = undefined;
// The MouseInteractionManager allocates a fresh interactionData object for
// every drag workflow, so its identity tells us when a new drag has begun.
let _dragData: unknown = undefined;

export function killCustomPan() {
    if (_tickerCallback) {
        canvas!.app?.ticker.remove(_tickerCallback);
        _tickerCallback = null;
        _lastMousePos = undefined;
        _targetPos = null;
    }
}

export function patchCanvasPanToDetectExternal() {
    const originalPan = canvas!.pan;

    canvas!.pan = function (options: Canvas.ViewPosition) {
        const isInternal = options?.__aerisInternal;

        if (!isInternal) {
            killCustomPan();
        }

        if (options && "__aerisInternal" in options) {
            delete options.__aerisInternal;
        }

        return originalPan.call(this, options);
    };
}

export function setupCustomDragRightMove(c: Canvas) {
    //@ts-expect-error override
    c._onDragRightMove = _onDragRightMove;
}

export function setupCanvasResetOrigin() {
    window.addEventListener("pointerup", () => {
        _lastMousePos = undefined;
    });
}

export function _onDragRightMove(
    this: Canvas,
    // Declared as a generic FederatedEvent by core; it is a pointer event at
    // runtime, so cast to reach the pointer-specific properties.
    event: PIXI.FederatedEvent<UIEvent | PIXI.PixiTouch>
) {
    if (!canvas!.app || !canvas!.stage) return;

    const pointerEvent = event as unknown as PIXI.FederatedPointerEvent;
    const globalX = pointerEvent.globalX;
    const globalY = pointerEvent.globalY;
    const movementX = pointerEvent.movementX;
    const movementY = pointerEvent.movementY;

    // A new drag workflow must never measure from where the previous one
    // ended (e.g. if its pointerup was swallowed), or the view would jump.
    const dragData = (event as { interactionData?: unknown }).interactionData;
    if (dragData !== _dragData) {
        _dragData = dragData;
        _lastMousePos = undefined;
    }

    _lastMousePos ??= {
        x: globalX - movementX,
        y: globalY - movementY,
    };

    const mousePosWorld = { x: globalX, y: globalY };

    if (!_lastMousePos) return;

    if (
        mousePosWorld.x === _lastMousePos.x &&
        mousePosWorld.y === _lastMousePos.y
    )
        return;

    killCustomWheel();

    const base = _targetPos ?? canvas!.stage.pivot;

    // Keep the target inside the area the canvas can actually reach. An
    // unreachable target would leave the ticker panning forever and force the
    // user to drag back through a dead zone before the view moved again.
    const constrained = canvas!._constrainView({
        x: base.x - (mousePosWorld.x - _lastMousePos.x) / canvas!.stage.scale.x,
        y: base.y - (mousePosWorld.y - _lastMousePos.y) / canvas!.stage.scale.y,
    });
    _targetPos = { x: constrained.x, y: constrained.y };

    _lastMousePos = mousePosWorld;

    // Reset Token tab cycling, as the core handler does
    const tokens = canvas!.tokens as { _tabIndex?: number | null } | undefined;
    if (tokens) tokens._tabIndex = null;

    if (_tickerCallback) return;

    _tickerCallback = () => {
        // The scene may be torn down while the animation is still running
        if (!canvas!.ready || !_targetPos || !canvas!.stage) {
            killCustomPan();
            return;
        }

        const delta = (canvas!.app!.ticker.deltaMS || 16.666) / 1000;

        const curX = canvas!.stage.pivot.x;
        const curY = canvas!.stage.pivot.y;

        const distX = _targetPos.x - curX;
        const distY = _targetPos.y - curY;

        const factor = 1 - Math.exp(-getCameraPanSpeed() * delta);
        const newX = curX + distX * factor;
        const newY = curY + distY * factor;

        canvas!.pan({ x: newX, y: newY, __aerisInternal: true });

        if (Math.abs(distX) < 1 && Math.abs(distY) < 1) {
            killCustomPan();
        }
    };

    canvas!.app.ticker.add(_tickerCallback);
}
