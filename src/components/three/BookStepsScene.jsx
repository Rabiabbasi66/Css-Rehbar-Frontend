import { useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { ContactShadows, Float, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';

function BookAndStepsMesh() {
  const groupRef = useRef(null);

  useFrame((state, delta) => {
    if (!groupRef.current) return;
    const t = state.clock.getElapsedTime();

    // Slow gentle oscillation + subtle pointer response
    const targetRotY = -0.22 + state.pointer.x * 0.18 + Math.sin(t * 0.35) * 0.05;
    const targetRotX = 0.28 - state.pointer.y * 0.1 + Math.cos(t * 0.3) * 0.025;

    groupRef.current.rotation.y = THREE.MathUtils.lerp(
      groupRef.current.rotation.y,
      targetRotY,
      Math.min(1, delta * 2.5)
    );
    groupRef.current.rotation.x = THREE.MathUtils.lerp(
      groupRef.current.rotation.x,
      targetRotX,
      Math.min(1, delta * 2.5)
    );
  });

  return (
    <Float speed={1.1} rotationIntensity={0.06} floatIntensity={0.18}>
      <group ref={groupRef} position={[0, -0.1, 0]}>
        {/* Spine */}
        <RoundedBox args={[0.28, 0.16, 2.25]} radius={0.05} position={[0, -0.34, 0]}>
          <meshStandardMaterial color="#0B3A47" roughness={0.45} metalness={0.05} />
        </RoundedBox>

        {/* Left Hardcover & Page Stack */}
        <group position={[-0.95, -0.24, 0]} rotation={[0, 0, -0.14]}>
          <RoundedBox args={[1.85, 0.12, 2.25]} radius={0.04} position={[0, -0.08, 0]}>
            <meshStandardMaterial color="#0F4C5C" roughness={0.42} metalness={0.06} />
          </RoundedBox>
          <RoundedBox args={[1.7, 0.18, 2.08]} radius={0.04} position={[0.04, 0.07, 0]}>
            <meshStandardMaterial color="#FFFFFF" roughness={0.65} />
          </RoundedBox>
          <RoundedBox args={[1.58, 0.05, 1.94]} radius={0.02} position={[0.06, 0.18, 0]}>
            <meshStandardMaterial color="#EEF3F7" roughness={0.7} />
          </RoundedBox>
        </group>

        {/* Right Hardcover & Page Stack */}
        <group position={[0.95, -0.24, 0]} rotation={[0, 0, 0.14]}>
          <RoundedBox args={[1.85, 0.12, 2.25]} radius={0.04} position={[0, -0.08, 0]}>
            <meshStandardMaterial color="#0F4C5C" roughness={0.42} metalness={0.06} />
          </RoundedBox>
          <RoundedBox args={[1.7, 0.18, 2.08]} radius={0.04} position={[-0.04, 0.07, 0]}>
            <meshStandardMaterial color="#FFFFFF" roughness={0.65} />
          </RoundedBox>
          <RoundedBox args={[1.58, 0.05, 1.94]} radius={0.02} position={[-0.06, 0.18, 0]}>
            <meshStandardMaterial color="#EEF3F7" roughness={0.7} />
          </RoundedBox>
        </group>

        {/* Rising Step 1 — Teal */}
        <RoundedBox args={[0.76, 0.24, 0.72]} radius={0.06} position={[-0.58, 0.18, 0.18]}>
          <meshStandardMaterial color="#0F4C5C" roughness={0.35} metalness={0.08} />
        </RoundedBox>

        {/* Rising Step 2 — Marigold */}
        <RoundedBox args={[0.82, 0.24, 0.72]} radius={0.06} position={[0.02, 0.54, 0.02]}>
          <meshStandardMaterial color="#F2A900" roughness={0.32} metalness={0.1} />
        </RoundedBox>

        {/* Rising Step 3 — Coral */}
        <RoundedBox args={[0.88, 0.24, 0.72]} radius={0.06} position={[0.64, 0.9, -0.14]}>
          <meshStandardMaterial color="#E4572E" roughness={0.32} metalness={0.08} />
        </RoundedBox>

        {/* Milestone Prism above top step */}
        <mesh position={[0.64, 1.38, -0.14]} rotation={[0.4, 0.6, 0.2]}>
          <octahedronGeometry args={[0.18, 0]} />
          <meshStandardMaterial color="#F2A900" roughness={0.25} metalness={0.18} />
        </mesh>
      </group>
    </Float>
  );
}

export default function BookStepsScene() {
  return (
    <Canvas
      dpr={[1, 1.75]}
      camera={{ position: [0, 0.9, 5.2], fov: 38 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }}
      style={{ width: '100%', height: '100%', minHeight: '300px' }}
      aria-label="Interactive 3D open book with rising steps"
    >
      <ambientLight intensity={0.85} />
      <directionalLight position={[4, 6, 5]} intensity={1.15} color="#FFFDF8" />
      <directionalLight position={[-4, 3, -3]} intensity={0.45} color="#D9EDF2" />
      <BookAndStepsMesh />
      <ContactShadows
        position={[0, -1.15, 0]}
        opacity={0.28}
        scale={7}
        blur={2.4}
        far={3}
        color="#14213D"
      />
    </Canvas>
  );
}
