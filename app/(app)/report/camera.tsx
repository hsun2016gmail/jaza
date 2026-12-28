import { cameraTime } from "@/lib/review";

export type Camera = { camera_name?: string; camera_offset_minutes?: number };

export function CameraTime({ label, at, zone, camera }: { label: string; at: string; zone: string; camera: Camera | null }) {
  return (
    <p className="mt-1 flex flex-wrap items-baseline justify-between gap-x-3">
      <span className="text-muted">
        {label}
        {camera?.camera_name && `، ${camera.camera_name}`}
      </span>
      <span dir="ltr" className="font-bold tabular-nums">
        {cameraTime(at, zone, camera?.camera_offset_minutes)}
      </span>
    </p>
  );
}
