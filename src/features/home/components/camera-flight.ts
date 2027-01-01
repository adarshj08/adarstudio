import * as THREE from "three";

// A linear camera position makes the final centimetres dominate the zoom.
// Interpolate the subject separately and change distance by a constant ratio.
export function cameraFlight() {
  const from = new THREE.Vector3(), to = new THREE.Vector3();
  let r0 = 1, r1 = 1, progress = 0, last = 0, duration = 1;
  return {
    begin(start:THREE.PerspectiveCamera,end:THREE.PerspectiveCamera,
      startDistance:number,endDistance:number,now:number) {
      r0 = startDistance || 1;
      r1 = endDistance || 1;
      start.getWorldDirection(from).multiplyScalar(r0).add(start.position);
      end.getWorldDirection(to).multiplyScalar(r1).add(end.position);
      // The wide camera has no fixed subject. Match the other endpoint's
      // subject depth so reversing the move retraces the same path.
      if (!startDistance) {
        r0 = start.position.distanceTo(to);
        start.getWorldDirection(from).multiplyScalar(r0).add(start.position);
      }
      if (!endDistance) {
        r1 = end.position.distanceTo(from);
        end.getWorldDirection(to).multiplyScalar(r1).add(end.position);
      }
      const turn = start.quaternion.angleTo(end.quaternion);
      duration = 1250+Math.min(850,Math.max(Math.abs(Math.log(r1/r0))*255,turn*485));
      progress = 0;
      last = now;
    },
    advance(now:number) {
      // Limit jumps after a stalled frame or a background tab.
      progress = Math.min(1,progress+THREE.MathUtils.clamp(now-last,0,32)/duration);
      last = Math.max(last,now);
      return THREE.MathUtils.smootherstep(progress,0,1);
    },
    pose(camera:THREE.PerspectiveCamera,start:THREE.PerspectiveCamera,end:THREE.PerspectiveCamera,t:number) {
      camera.quaternion.slerpQuaternions(start.quaternion,end.quaternion,t);
      if (t===0 || t===1) {
        camera.position.copy(t===0 ? start.position : end.position);
        return;
      }
      // Keep roll defined even when looking straight down at the player.
      const radius = r0*Math.pow(r1/r0,t);
      const focus = t+t*(1-t)*(r0-r1)/(r0+r1);
      camera.position.set(0,0,radius).applyQuaternion(camera.quaternion)
        .addScaledVector(from,1-focus).addScaledVector(to,focus);
    },
  };
}
