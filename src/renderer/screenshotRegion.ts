// 实时桌面的透明框选入口，仅处理选区和键盘，不读取或显示屏幕快照。
import './screenshotRegion.css';
import type {
  RegionCaptureApi,
  RegionRect,
} from '../shared/screenshot/regionCapture';

const api = (window as unknown as { regionCapture: RegionCaptureApi })
  .regionCapture;
const selection = document.getElementById('selection') as HTMLDivElement;
const shade = document.getElementById('shade') as HTMLDivElement;
const hint = document.getElementById('hint') as HTMLDivElement;
const cancel = document.getElementById('cancel') as HTMLButtonElement;
let origin: { x: number; y: number } | undefined;
let rect: RegionRect | undefined;
let ready = false;
let submitted = false;
let errorLabel = '';
const point = (event: PointerEvent) => ({
  x: Math.max(0, Math.min(innerWidth, event.clientX)),
  y: Math.max(0, Math.min(innerHeight, event.clientY)),
});
const cancelCapture = () => {
  if (!submitted) void api.cancel().catch(() => undefined);
};
cancel.addEventListener('click', cancelCapture);
document.addEventListener('keydown', event => {
  if (event.key === 'Escape') cancelCapture();
});
document.addEventListener('contextmenu', event => {
  event.preventDefault();
  cancelCapture();
});
document.addEventListener('pointerdown', event => {
  if (
    !ready ||
    submitted ||
    event.button !== 0 ||
    (event.target as Element).closest('button')
  )
    return;
  origin = point(event);
  rect = undefined;
  document.body.setPointerCapture(event.pointerId);
});
document.addEventListener('pointermove', event => {
  if (!origin || submitted) return;
  const current = point(event);
  rect = {
    x: Math.min(origin.x, current.x),
    y: Math.min(origin.y, current.y),
    width: Math.abs(current.x - origin.x),
    height: Math.abs(current.y - origin.y),
  };
  shade.hidden = true;
  selection.hidden = false;
  Object.assign(selection.style, {
    left: `${rect.x}px`,
    top: `${rect.y}px`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
  });
});
document.addEventListener('pointerup', () => {
  if (!origin || submitted) return;
  origin = undefined;
  if (!rect || rect.width < 2 || rect.height < 2) return;
  submitted = true;
  void api.select(rect).catch(() => {
    submitted = false;
    hint.textContent = errorLabel;
  });
});
void api
  .snapshot()
  .then(snapshot => {
    errorLabel = snapshot.copy.error;
    hint.textContent = snapshot.copy.instruction;
    cancel.setAttribute('aria-label', snapshot.copy.cancel);
    cancel.title = snapshot.copy.cancel;
    ready = true;
  })
  .catch(() => cancelCapture());
