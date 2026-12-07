import { killCustomPan } from "./rightClick";
import { getCameraZoomSpeed } from "./settings/cameraZoomSpeed";
import { getMouseWorldPosition } from "./utils/canvas";

let _tickerCallback: ((deltaFrame: number) => void) | null = null;

export function killCustomWheel() {
	if (_tickerCallback) {
		canvas!.app?.ticker.remove(_tickerCallback);
		_tickerCallback = null;
		window.__targetScale = undefined;
	}
}

export function setupCustomMouseWheel() {
	//@ts-expect-error not protected >:)
	canvas._onMouseWheel = _onMouseWheel;
}

export function _onMouseWheel(event: WheelEvent) {
	if (!canvas!.app) return;

	const mouseWorld = getMouseWorldPosition({
		x: event.clientX,
		y: event.clientY,
	});

	if (!mouseWorld) return;

	// Foundry's MouseManager sets event.delta before dispatching (negative = zoom in);
	// fall back to the native deltaY in case the handler is invoked directly
	const rawDelta = (event as WheelEvent & { delta?: number }).delta ?? event.deltaY;
	let dz = rawDelta < 0 ? 1.05 : 0.95;

	const targetScale = (window.__targetScale =
		(window.__targetScale ?? canvas!.stage?.scale.x ?? 1) * dz);

	killCustomWheel();
	killCustomPan();

	window.__targetScale = canvas!._constrainView({ scale: targetScale }).scale;

	_tickerCallback = () => {
		// The scene may be torn down while the animation is still running
		if (!canvas!.ready || !canvas!.stage) {
			killCustomWheel();
			return;
		}

		// deltaMS is the time since the last tick in milliseconds
		const delta = (canvas!.app!.ticker.deltaMS || 16.666) / 1000;

		const curScale = canvas!.stage.scale.x;

		const targetScale = window.__targetScale ?? curScale;
		const ds = targetScale - curScale;

		const factor = 1 - Math.exp(-getCameraZoomSpeed() * delta);

		// Once close enough, land exactly on the target so the zoom limits
		// (and round values like 1.0) are actually reachable
		const done = Math.abs(ds) < curScale * 0.002;
		const newScale = done ? targetScale : curScale + ds * factor;

		const dx =
			(mouseWorld.x - canvas!.stage.pivot.x) * (1 - curScale / newScale);
		const dy =
			(mouseWorld.y - canvas!.stage.pivot.y) * (1 - curScale / newScale);

		canvas!.pan({
			x: canvas!.stage.pivot.x + dx,
			y: canvas!.stage.pivot.y + dy,
			scale: newScale,
		});

		if (done) killCustomWheel();
	};

	// Register and start ticking
	canvas!.app.ticker.add(_tickerCallback);
}
