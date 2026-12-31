/**
 * Camera-relative movement on the X/Z plane.
 * World convention: a character facing rotation 0 looks toward local -Z.
 * W/S move along camera forward/back; A/D move along camera left/right.
 */
export function getCameraRelativeMove(ahead, strafe, yaw) {
  const forwardX = -Math.sin(yaw);
  const forwardZ = -Math.cos(yaw);
  // Forward crossed with world-up gives the camera's screen-right vector.
  const rightX = -forwardZ;
  const rightZ = forwardX;

  let x = forwardX * ahead + rightX * strafe;
  let z = forwardZ * ahead + rightZ * strafe;
  const length = Math.hypot(x, z);
  if (length === 0) return { x: 0, z: 0, length: 0 };
  if (length > 1) {
    x /= length;
    z /= length;
  }
  return { x, z, length: Math.min(1, length) };
}
