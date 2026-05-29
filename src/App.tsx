import React, { useState, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Center, useGLTF } from '@react-three/drei';
import * as THREE from 'three';

// ==========================================
// MOCK DATA PAYLOADS (Dashboard Modules)
// ==========================================
const DRILL_LESSONS = {
  recommended: [
    { id: "l1", title: "Cranial Biomechanics of the Kem Kem Snout Group", category: "Theropoda", specimenId: "spino-001", duration: "18 min", difficulty: "Advanced Review" },
    { id: "l2", title: "Soft Tissue Oral Seals & Lip Enamel Preservation", category: "Anatomy", specimenId: "trex-002", duration: "12 min", difficulty: "Baseline" },
    { id: "l3", title: "Bone Density & Semiaquatic Ballast Mechanics", category: "Histology", specimenId: "spino-001", duration: "24 min", difficulty: "Intermediate" }
  ],
  myLessons: [
    { id: "ml1", title: "Hell Creek Ecological Boundary Overhaul", category: "Stratigraphy", specimenId: "trex-002", duration: "15 min", difficulty: "Intermediate" },
    { id: "ml2", title: "Tadpole Tail Propulsion Metrics vs Cetacean Tail Flukes", category: "Locomotion", specimenId: "spino-001", duration: "32 min", difficulty: "Advanced Review" }
  ]
};

const PALEO_DATABASE = [
  {
    id: "spino-001",
    scientificName: "Spinosaurus mirabilis",
    commonName: "Spinosaurus",
    clade: "Spinosauridae",
    formation: "Kem Kem Formation",
    age: "95 Million Years Ago (Cenomanian)",
    coordinates: { lat: 31.2, lng: -4.1 },
    reconstructions: [
      { id: "s1", year: 1915, title: "Classic Tripod Bipedalism", fileName: "spinosaurus-2001.glb", modelScale: [1, 1, 1], modelPosition: [0, -0.5, 0], sliceX: [999, 999], paperTitle: "Ergebnisse der Forschungsreisen Prof. E. Stromers...", changeSummary: "Initial bipedal framework dragging tail on dirt floor." },
      { id: "s2", year: 2014, title: "The Quadrupedal Shift", fileName: "spinosaurus-2014.glb", modelScale: [1, 1, 1], modelPosition: [0, -0.5, 0], sliceX: [-0.6, 0.4], paperTitle: "Semiaquatic adaptations in a mega-theropod (Ibrahim et al.)", changeSummary: "Pelvis and hindlimbs scaled down by 40%. Knuckle-walking posture." },
      { id: "s3", year: 2020, title: "The Tadpole Swim Fin", fileName: "spinosaurus-inaccurate-2020.glb", modelScale: [0.8, 0.8, 0.8], modelPosition: [0, -0.2, 0], sliceX: [-5.0, -1.0], paperTitle: "Tail-propelled aquatic locomotion in a theropod (Ibrahim et al.)", changeSummary: "Discovery of ultra-tall flat tail vertebrae creating a high-thrust swim fin." },
      { id: "s4", year: 2026, title: "The Scimitar Skull Crest", fileName: "spinosaurus-mirabilis-2026.glb", modelScale: [0.35, 0.35, 0.35], modelPosition: [0, -0.7, 0], sliceX: [1.2, 5.0], paperTitle: "Cranial modifications and display anatomy in Spinosaurus (Sereno et al.)", changeSummary: "Integration of the thin, high-keratin scimitar crest over the snout." }
    ]
  },
  {
    id: "trex-002",
    scientificName: "Tyrannosaurus rex",
    commonName: "Tyrannosaurus",
    clade: "Tyrannosauridae",
    formation: "Hell Creek Formation",
    age: "66 Million Years Ago (Maastrichtian)",
    coordinates: { lat: 45.5, lng: -106.3 },
    reconstructions: [
      { id: "t1", year: 1905, title: "Osborn's Standing King", fileName: "spinosaurus-2001.glb", modelScale: [1, 1, 1], modelPosition: [0, -0.5, 0], sliceX: [999, 999], paperTitle: "Tyrannosaurus and other Cretaceous theropods", changeSummary: "Traditional bipedal interpretation. Heavy structural posture." }
    ]
  }
];

// ==========================================
// Procedural Earth Globe Wireframe Graphics Node
// ==========================================
function GlobeMesh({ onSelectLocation }: { onSelectLocation: (id: string) => void }) {
  const groupRef = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (groupRef.current) groupRef.current.rotation.y = state.clock.getElapsedTime() * 0.05;
  });

  return (
    <group ref={groupRef}>
      <mesh castShadow receiveShadow>
        <sphereGeometry args={[2.0, 32, 32]} />
        <meshStandardMaterial color="#0e1f1c" wireframe roughness={0.8} />
      </mesh>
      {/* Kem Kem Hotspot Coordinate Anchor Point */}
      <mesh position={[1.5, 1.0, 1.0]} onClick={() => onSelectLocation("spino-001")} cursor="pointer">
        <boxGeometry args={[0.2, 0.2, 0.2]} />
        <meshStandardMaterial color="#22d3ee" emissive="#0891b2" emissiveIntensity={2} />
      </mesh>
      {/* Hell Creek Hotspot Coordinate Anchor Point */}
      <mesh position={[-1.2, 1.2, -1.0]} onClick={() => onSelectLocation("trex-002")} cursor="pointer">
        <boxGeometry args={[0.2, 0.2, 0.2]} />
        <meshStandardMaterial color="#14b8a6" emissive="#0f766e" emissiveIntensity={2} />
      </mesh>
    </group>
  );
}

// ==========================================
// Model Mesh Processing Engine Loop
// ==========================================
function PaleoMesh({ reconstruction, isGlowActive }: { reconstruction: any, isGlowActive: boolean }) {
  const groupRef = useRef<THREE.Group>(null);
  const { scene } = useGLTF(`/${reconstruction.fileName}`);

  useFrame((state) => {
    if (groupRef.current) groupRef.current.rotation.y = state.clock.getElapsedTime() * 0.04;
  });

  const processedScene = useMemo(() => {
    const clone = scene.clone();
    const box = new THREE.Box3().setFromObject(clone);
    const center = new THREE.Vector3();
    box.getCenter(center);

    clone.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true;
        child.receiveShadow = true;
        if (child.material) {
          child.material.roughness = 0.5;
          const worldPos = new THREE.Vector3();
          child.getWorldPosition(worldPos);
          const relativeX = worldPos.x - center.x;
          const inZone = relativeX >= reconstruction.sliceX[0] && relativeX <= reconstruction.sliceX[1];

          if (isGlowActive && inZone) {
            child.material.emissive = new THREE.Color('#00f0ff');
            child.material.emissiveIntensity = 2.0;
          } else {
            child.material.emissive = new THREE.Color('#111818');
            child.material.emissiveIntensity = 0.3;
          }
        }
      }
    });
    return clone;
  }, [scene, reconstruction, isGlowActive]);

  return <group ref={groupRef}><primitive object={processedScene} scale={reconstruction.modelScale} position={reconstruction.modelPosition} /></group>;
}

// ==========================================
// CORE APPLICATION DASHBOARD MAIN SWITCHER
// ==========================================
export default function EnchiridionApp() {
  const [currentScreen, setCurrentScreen] = useState<'home' | 'search' | 'learn'>('home');
  const [searchMode, setSearchMode] = useState<'globe' | 'tree'>('globe');
  const [selectedSpecimen, setSelectedSpecimen] = useState(PALEO_DATABASE[0]);
  const [currentYear, setCurrentYear] = useState<number>(2026);
  const [isDiffMode, setIsDiffMode] = useState<boolean>(false);
  const [compareYear, setCompareYear] = useState<number>(2014);
  const [isGlowActive, setIsGlowActive] = useState<boolean>(false);

  const activeReconstruction = useMemo(() => {
    const valid = [...selectedSpecimen.reconstructions].filter(r => r.year <= currentYear).sort((a, b) => b.year - a.year);
    return valid[0] || selectedSpecimen.reconstructions[0];
  }, [selectedSpecimen, currentYear]);

  const compareReconstruction = useMemo(() => {
    const valid = [...selectedSpecimen.reconstructions].filter(r => r.year <= compareYear).sort((a, b) => b.year - a.year);
    return valid[0] || selectedSpecimen.reconstructions[0];
  }, [selectedSpecimen, compareYear]);

  return (
    <div style={{ display: 'flex', width: '100vw', height: '100vh', backgroundColor: '#050a0a', color: '#d1e5e5', fontFamily: 'sans-serif', overflow: 'hidden' }}>
      
      {/* GLOBAL MASTER SYSTEM NAVIGATION SIDEBAR */}
      <nav style={{ width: '80px', backgroundColor: '#091212', borderRight: '1px solid #112622', display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: '24px', gap: '28px', boxSizing: 'border-box' }}>
        <div style={{ fontWeight: 900, color: '#14b8a6', fontSize: '18px', fontFamily: 'monospace' }}>Ω</div>
        
        <button onClick={() => setCurrentScreen('home')} style={{ width: '48px', height: '48px', borderRadius: '12px', border: 'none', backgroundColor: currentScreen === 'home' ? '#14b8a620' : 'transparent', color: currentScreen === 'home' ? '#22d3ee' : '#5f8a80', cursor: 'pointer', fontSize: '18px' }} title="Main Hub Dashboard">🏠</button>
        <button onClick={() => setCurrentScreen('search')} style={{ width: '48px', height: '48px', borderRadius: '12px', border: 'none', backgroundColor: currentScreen === 'search' ? '#14b8a620' : 'transparent', color: currentScreen === 'search' ? '#22d3ee' : '#5f8a80', cursor: 'pointer', fontSize: '18px' }} title="Discovery Matrix Matrix Search">🔍</button>
        <button onClick={() => setCurrentScreen('learn')} style={{ width: '48px', height: '48px', borderRadius: '12px', border: 'none', backgroundColor: currentScreen === 'learn' ? '#14b8a620' : 'transparent', color: currentScreen === 'learn' ? '#22d3ee' : '#5f8a80', cursor: 'pointer', fontSize: '18px' }} title="3D Sandbox Learn Workspace">🦖</button>
      </nav>

      {/* DYNAMIC SCREEN BRANCH CONTAINER PANEL */}
      <div style={{ flex: 1, display: 'flex', minWidth: 0 }}>
        
        {/* ==========================================
            SCREEN TARGET 1: HOME PANEL VIEW
            ========================================== */}
        {currentScreen === 'home' && (
          <div style={{ flex: 1, p: '24px', display: 'flex', flexDirection: 'column', gap: '24px', padding: '24px', boxSizing: 'border-box', overflowY: 'auto' }}>
            <div>
              <span style={{ fontSize: '11px', fontFamily: 'monospace', color: '#14b8a6', tracking: '1px' }}>CREATOR DASHBOARD PROFILE</span>
              <h2 style={{ margin: '4px 0 0 0', fontSize: '28px', fontWeight: 900 }}>Enchiridion Video Production Matrix</h2>
            </div>

            {/* Featured Hero Lesson Banner Card */}
            <div style={{ background: 'linear-gradient(135deg, #0e2220 0%, #061111 100%)', borderRadius: '16px', border: '1px solid #14b8a630', padding: '32px', position: 'relative', overflow: 'hidden' }}>
              <div style={{ position: 'relative', zIndex: 2, maxWidth: '550px' }}>
                <span style={{ backgroundColor: '#14b8a630', px: '10px', py: '4px', fontSize: '10px', fontFamily: 'monospace', color: '#22d3ee', padding: '4px 8px', borderRadius: '4px' }}>FEATURED SYSTEM TOPIC</span>
                <h3 style={{ fontSize: '22px', margin: '12px 0 8px 0', fontWeight: 800 }}>Spinosaurus mirabilis: The 2026 Scimitar Skull Crest Analysis</h3>
                <p style={{ fontSize: '13px', color: '#749e96', lineHeight: '1.5', margin: '0 0 20px 0' }}>Biomechanical stress profiling confirms wading restrictions. Deep dive the academic parameters to generate high-retention animation asset templates.</p>
                <button onClick={() => { setSelectedSpecimen(PALEO_DATABASE[0]); setCurrentScreen('learn'); }} style={{ padding: '10px 20px', borderRadius: '8px', border: 'none', backgroundColor: '#14b8a6', color: '#050a0a', fontWeight: 'bold', cursor: 'pointer' }}>Launch 3D Workspace Engine</button>
              </div>
            </div>

            {/* Recommended Feed Grid Layout Section */}
            <div>
              <h3 style={{ fontSize: '16px', fontWeight: 800, color: '#f3f4f6', marginBottom: '12px' }}>New Lessons Recommended Feed</h3>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '16px' }}>
                {DRILL_LESSONS.recommended.map((lesson) => (
                  <div key={lesson.id} style={{ backgroundColor: '#091212', borderRadius: '12px', border: '1px solid #112622', padding: '16px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '12px' }}>
                    <div>
                      <div style={{ display: 'flex', justifySizing: 'border-box', justifyContent: 'space-between', fontSize: '10px', fontFamily: 'monospace', color: '#14b8a6' }}>
                        <span>{lesson.category}</span>
                        <span>{lesson.duration}</span>
                      </div>
                      <h4 style={{ margin: '8px 0 0 0', fontSize: '13px', fontWeight: 700, lineHeight: '1.4' }}>{lesson.title}</h4>
                    </div>
                    <button onClick={() => { const target = PALEO_DATABASE.find(p => p.id === lesson.specimenId) || PALEO_DATABASE[0]; setSelectedSpecimen(target); setCurrentScreen('learn'); }} style={{ width: '100%', padding: '8px', borderRadius: '6px', border: '1px solid #112622', backgroundColor: '#050a0a', color: '#22d3ee', cursor: 'pointer', fontSize: '11px', fontWeight: 'bold' }}>Study Module</button>
                  </div>
                ))}
              </div>
            </div>

            {/* User Personal Portfolio Runway List row Section */}
            <div>
              <h3 style={{ fontSize: '16px', fontWeight: 800, color: '#f3f4f6', marginBottom: '12px' }}>My Active Scripting Lessons</h3>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                {DRILL_LESSONS.myLessons.map((lesson) => (
                  <div key={lesson.id} style={{ backgroundColor: '#091212', borderRadius: '12px', border: '1px solid #112622', padding: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <span style={{ fontSize: '10px', fontFamily: 'monospace', color: '#5f8a80' }}>{lesson.category} • {lesson.difficulty}</span>
                      <h4 style={{ margin: '4px 0 0 0', fontSize: '13px', fontWeight: 700 }}>{lesson.title}</h4>
                    </div>
                    <button onClick={() => setCurrentScreen('learn')} style={{ padding: '8px 16px', borderRadius: '6px', border: 'none', backgroundColor: '#112622', color: '#14b8a6', fontWeight: 'bold', fontSize: '11px', cursor: 'pointer' }}>Resume</button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ==========================================
            SCREEN TARGET 2: SEARCH ENGINE GEOGRAPHIC PANEL VIEW
            ========================================== */}
        {currentScreen === 'search' && (
          <div style={{ flex: 1, display: 'flex', minWidth: 0 }}>
            {/* Left Main Matrix Canvas Segment */}
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '24px', gap: '16px', minWidth: 0, boxSizing: 'border-box' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ width: '100%', maxWidth: '380px' }}>
                  <input type="text" placeholder="🔍 Global Keyword Matrix Search..." style={{ width: '100%', backgroundColor: '#091212', border: '1px solid #112622', borderRadius: '8px', padding: '10px 14px', fontSize: '12px', color: '#e2f1f1', fontFamily: 'monospace', outline: 'none' }} />
                </div>
                {/* Search Tree/Globe Mode Toggle buttons */}
                <div style={{ backgroundColor: '#091212', padding: '4px', borderRadius: '8px', border: '1px solid #112622', display: 'flex', gap: '4px' }}>
                  <button onClick={() => setSearchMode('globe')} style={{ padding: '6px 12px', borderRadius: '4px', border: 'none', fontSize: '11px', fontWeight: 'bold', cursor: 'pointer', backgroundColor: searchMode === 'globe' ? '#14b8a6' : 'transparent', color: searchMode === 'globe' ? '#050a0a' : '#749e96' }}>3D Earth Globe</button>
                  <button onClick={() => setSearchMode('tree')} style={{ padding: '6px 12px', borderRadius: '4px', border: 'none', fontSize: '11px', fontWeight: 'bold', cursor: 'pointer', backgroundColor: searchMode === 'tree' ? '#14b8a6' : 'transparent', color: searchMode === 'tree' ? '#050a0a' : '#749e96' }}>Knowledge Cladogram Tree</button>
                </div>
              </div>

              {/* Dynamic Interactive Panel Arena */}
              <div style={{ flex: 1, backgroundColor: '#091111', borderRadius: '12px', border: '1px solid #112d27', overflow: 'hidden', position: 'relative' }}>
                {searchMode === 'globe' ? (
                  <Canvas camera={{ position: [0, 0, 4], fov: 45 }}>
                    <ambientLight intensity={1.5} />
                    <pointLight position={[10, 10, 10]} intensity={1.2} />
                    <Center>
                      <GlobeMesh onSelectLocation={(id) => { const target = PALEO_DATABASE.find(p => p.id === id); if (target) setSelectedSpecimen(target); }} />
                    </Center>
                    <OrbitControls enableZoom={true} minDistance={2.5} maxDistance={6.0} />
                  </Canvas>
                ) : (
                  /* High Density 2D branching tree mapping to sketch view 2 */
                  <div style={{ width: '100%', height: '100%', padding: '24px', boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '40px', fontFamily: 'monospace' }}>
                      <div style={{ padding: '12px', border: '1px solid #112622', borderRadius: '6px', backgroundColor: '#050a0a' }}>Dinosauria</div>
                      <div style={{ fontSize: '18px', color: '#14b8a6' }}>➔</div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                        <button onClick={() => { setSelectedSpecimen(PALEO_DATABASE[0]); }} style={{ padding: '12px', border: '1px solid #14b8a6', borderRadius: '6px', backgroundColor: '#14b8a610', color: '#22d3ee', cursor: 'pointer', textAlign: 'left' }}>└─ Spinosauridae Matrix</button>
                        <button onClick={() => { setSelectedSpecimen(PALEO_DATABASE[1]); }} style={{ padding: '12px', border: '1px solid #112622', borderRadius: '6px', backgroundColor: '#050a0a', color: '#749e96', cursor: 'pointer', textAlign: 'left' }}>└─ Tyrannosauridae Matrix</button>
                      </div>
                    </div>
                  </div>
                )}
                <div style={{ position: 'absolute', bottom: '12px', left: '12px', fontSize: '10px', fontFamily: 'monospace', color: '#0f766e', backgroundColor: '#050a0a/80', padding: '4px 8px', borderRadius: '4px' }}>
                  {searchMode === 'globe' ? "⚡ MAP RADAR HOVER ACTIVE // CLICK PIN POINT COORDINATES TO MOUNT SPECIES" : "⚡ PARSING CLADISTIC PHYLOGENETIC TOPOLOGY NODE LINKS"}
                </div>
              </div>
            </div>

            {/* Unified Right Target Profile Inspector Panel */}
            <aside style={{ width: '320px', backgroundColor: '#091212', borderLeft: '1px solid #112622', padding: '20px', display: 'flex', flexDirection: 'column', justifySizing: 'border-box', justifyContent: 'space-between', boxSizing: 'border-box' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div>
                  <span style={{ fontSize: '10px', fontFamily: 'monospace', color: '#14b8a6', fontWeight: 'bold' }}>SELECTED SEARCH DISCOVERY TARGET</span>
                  <h3 style={{ margin: '4px 0 0 0', fontSize: '18px', fontWeight: 800 }}>{selectedSpecimen.commonName}</h3>
                  <p style={{ margin: '2px 0 0 0', fontSize: '11px', fontStyle: 'italic', color: '#64748b' }}>{selectedSpecimen.scientificName}</p>
                </div>
                <div style={{ height: '1px', backgroundColor: '#112622' }} />
                <div style={{ fontSize: '12px', spaceY: '8px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div><span style={{ color: '#0f766e', fontFamily: 'monospace', block: 'true', display: 'block', fontSize: '10px' }}>STRATIGRAPHIC HORIZON</span><span style={{ color: '#e2f1f1' }}>{selectedSpecimen.formation}</span></div>
                  <div><span style={{ color: '#0f766e', fontFamily: 'monospace', block: 'true', display: 'block', fontSize: '10px' }}>GEOCHRONOLOGICAL AGE</span><span style={{ color: '#e2f1f1' }}>{selectedSpecimen.age}</span></div>
                  <div><span style={{ color: '#0f766e', fontFamily: 'monospace', block: 'true', display: 'block', fontSize: '10px' }}>RECORDED DISCOVERY snapshot MARKS</span><span style={{ color: '#14b8a6', fontWeight: 'bold' }}>{selectedSpecimen.reconstructions.length} Historical Paradigm Versions</span></div>
                </div>
              </div>
              <button onClick={() => setCurrentScreen('learn')} style={{ width: '100%', padding: '14px', borderRadius: '10px', border: 'none', background: 'linear-gradient(to right, #14b8a6, #22d3ee)', color: '#050a0a', fontWeight: 'bold', fontSize: '12px', textTransform: 'uppercase', cursor: 'pointer' }}>Deploy 3D Inspection Lab</button>
            </aside>
          </div>
        )}

        {/* ==========================================
            SCREEN TARGET 3: LEARN SCREEN 3D WORKSPACE VIEW
            ========================================== */}
        {currentScreen === 'learn' && (
          <div style={{ flex: 1, display: 'flex', minWidth: 0 }}>
            <main style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '24px', gap: '20px', boxSizing: 'border-box', minWidth: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <span style={{ fontSize: '11px', fontFamily: 'monospace', color: '#14b8a6', fontWeight: 'bold' }}>WORKSPACE CONTEXT // ANALYTICAL INSPECTION STAGE</span>
                  <h2 style={{ margin: '4px 0 0 0', fontSize: '24px', fontWeight: 800 }}>{selectedSpecimen.commonName} <span style={{ fontSize: '14px', fontWeight: 400, color: '#6b7280', fontStyle: 'italic' }}>({selectedSpecimen.scientificName})</span></h2>
                </div>

                <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                  <button onClick={() => setIsGlowActive(!isGlowActive)} style={{ padding: '10px 14px', borderRadius: '10px', border: isGlowActive ? '1px solid #06b6d440' : '1px solid #112622', backgroundColor: isGlowActive ? '#06b6d415' : '#091212', color: isGlowActive ? '#22d3ee' : '#64748b', fontSize: '12px', fontWeight: 'bold', cursor: 'pointer', fontFamily: 'monospace' }}>
                    {isGlowActive ? '⚡ PATCH_GLOW: ACTIVE' : '⚫ PATCH_GLOW: INACTIVE'}
                  </button>

                  <div style={{ backgroundColor: '#091212', padding: '4px', borderRadius: '10px', border: '1px solid #112622', display: 'flex', gap: '4px' }}>
                    <button onClick={() => setIsDiffMode(false)} style={{ padding: '8px 16px', borderRadius: '6px', border: 'none', fontSize: '12px', fontWeight: 'bold', cursor: 'pointer', backgroundColor: !isDiffMode ? '#14b8a6' : 'transparent', color: !isDiffMode ? '#050a0a' : '#749e96' }}>Standard View</button>
                    <button onClick={() => setIsDiffMode(true)} style={{ padding: '8px 16px', borderRadius: '6px', border: 'none', fontSize: '12px', fontWeight: 'bold', cursor: 'pointer', backgroundColor: isDiffMode ? '#14b8a6' : 'transparent', color: isDiffMode ? '#050a0a' : '#749e96' }}>DinoDiff Split</button>
                  </div>
                </div>
              </div>

              {/* Main Interactive Studio Canvas rendering frames */}
              <div style={{ flex: 1, minHeight: 0 }}>
                {!isDiffMode ? (
                  <LocalModelViewer reconstruction={activeReconstruction} isLightMode={false} isGlowActive={isGlowActive} />
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', width: '100%', height: '100%' }}>
                    <div style={{ position: 'relative', height: '100%' }}>
                      <div style={{ position: 'absolute', top: '12px', left: '12px', zIndex: 10, backgroundColor: '#14b8a6', color: '#050a0a', fontSize: '10px', fontFamily: 'monospace', fontWeight: 'bold', padding: '3px 8px', borderRadius: '4px' }}>BASE SPECIMEN LOG: {activeReconstruction.year}</div>
                      <LocalModelViewer reconstruction={activeReconstruction} isLightMode={false} isGlowActive={isGlowActive} />
                    </div>
                    <div style={{ position: 'relative', height: '100%' }}>
                      <div style={{ position: 'absolute', top: '12px', left: '12px', zIndex: 10, backgroundColor: '#22d3ee', color: '#050a0a', fontSize: '10px', fontFamily: 'monospace', fontWeight: 'bold', padding: '3px 8px', borderRadius: '4px' }}>CROSS COMPARISON: {compareReconstruction.year}</div>
                      <LocalModelViewer reconstruction={compareReconstruction} isLightMode={false} isGlowActive={isGlowActive} />
                    </div>
                  </div>
                )}
              </div>

              {/* TIMELINE RANGE CONTROL RUNWAY SLIDERS */}
              <div style={{ backgroundColor: '#091212', border: '1px solid #112622', padding: '16px', borderRadius: '12px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontFamily: 'monospace', color: '#64748b', marginBottom: '4px' }}>
                    <span>1915 REGISTRY</span>
                    <span style={{ color: '#14b8a6', fontWeight: 'bold' }}>{isDiffMode ? "PRIMARY MASTER REGISTRY CONTROLLER: " : "ACTIVE PARADIGM REVISION RECONSTRUCTION: "}{currentYear}</span>
                    <span>2026 CONSENSUS</span>
                  </div>
                  <input type="range" min="1915" max="2026" value={currentYear} onChange={(e) => setCurrentYear(parseInt(e.target.value))} style={{ width: '100%', accentColor: '#14b8a6', cursor: 'pointer' }} />
                </div>

                {isDiffMode && (
                  <div style={{ paddingTop: '10px', borderTop: '1px solid #112622' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontFamily: 'monospace', color: '#64748b', marginBottom: '4px' }}>
                      <span>1915 DEPLOY</span>
                      <span style={{ color: '#22d3ee', fontWeight: 'bold' }}>SECONDARY CROSS COMPARISON BENCHMARK REGISTRY: {compareYear}</span>
                      <span>2026 CONSENSUS</span>
                    </div>
                    <input type="range" min="1915" max="2026" value={compareYear} onChange={(e) => setCompareYear(parseInt(e.target.value))} style={{ width: '100%', accentColor: '#22d3ee', cursor: 'pointer' }} />
                  </div>
                )}
              </div>
            </main>

            {/* RIGHT SIDE PANEL ACCREDITATION CITATION READOUTS */}
            <aside style={{ width: '340px', backgroundColor: '#091212', padding: '20px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', borderLeft: '1px solid #112622', boxSizing: 'border-box', overflowY: 'auto' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
                {!isDiffMode ? (
                  <>
                    <div>
                      <span style={{ fontSize: '10px', fontFamily: 'monospace', color: '#0f766e', fontWeight: 'bold', textTransform: 'uppercase' }}>Consensus Version Profile</span>
                      <h3 style={{ margin: '4px 0 0 0', fontSize: '16px', fontWeight: 800, color: '#f3f4f6' }}>{activeReconstruction.title}</h3>
                    </div>
                    <div style={{ height: '1px', backgroundColor: '#112622' }} />
                    <div>
                      <span style={{ fontSize: '10px', fontFamily: 'monospace', color: '#14b8a6', fontWeight: 'bold', textTransform: 'uppercase', display: 'block', marginBottom: '6px' }}>Literature Citation</span>
                      <div style={{ backgroundColor: '#050a0a', padding: '14px', borderRadius: '10px', border: '1px solid #112622' }}>
                        <p style={{ margin: 0, fontSize: '12px', fontStyle: 'italic', color: '#94a3b8', lineHeight: '1.5', fontFamily: 'serif' }}>"{activeReconstruction.paperTitle}"</p>
                      </div>
                    </div>
                    <div>
                      <span style={{ fontSize: '10px', fontFamily: 'monospace', color: '#64748b', fontWeight: 'bold', textTransform: 'uppercase', display: 'block', marginBottom: '6px' }}>Morphological Patch Notes</span>
                      <p style={{ margin: 0, fontSize: '12px', color: '#749e96', lineHeight: '1.6', backgroundColor: '#0e1a1820', padding: '12px', borderRadius: '10px', border: '1px solid #112622' }}>{activeReconstruction.changeSummary}</p>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <span style={{ fontSize: '10px', fontFamily: 'monospace', color: '#22d3ee', fontWeight: 'bold', textTransform: 'uppercase' }}>DinoDiff Analytics Matrix</span>
                      <h3 style={{ margin: '4px 0 0 0', fontSize: '15px', fontWeight: 800, color: '#f3f4f6' }}>Comparing {activeReconstruction.year} vs {compareReconstruction.year}</h3>
                    </div>
                    <div style={{ height: '1px', backgroundColor: '#112622' }} />
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                      <div style={{ padding: '12px', backgroundColor: '#050a0a', borderRadius: '10px', borderLeft: '4px solid #14b8a6', borderTop: '1px solid #112622', borderBottom: '1px solid #112622', borderRight: '1px solid #112622' }}>
                        <span style={{ fontSize: '9px', fontFamily: 'monospace', color: '#14b8a6', fontWeight: 'bold' }}>[{activeReconstruction.year}] REVISION TRACK</span>
                        <p style={{ margin: '4px 0 0 0', fontSize: '11px', color: '#94a3b8', lineHeight: '1.5' }}>{activeReconstruction.changeSummary}</p>
                      </div>
                      <div style={{ padding: '12px', backgroundColor: '#050a0a', borderRadius: '10px', borderLeft: '4px solid #22d3ee', borderTop: '1px solid #112622', borderBottom: '1px solid #112622', borderRight: '1px solid #112622' }}>
                        <span style={{ fontSize: '9px', fontFamily: 'monospace', color: '#22d3ee', fontWeight: 'bold' }}>[{compareReconstruction.year}] REVISION TRACK</span>
                        <p style={{ margin: '4px 0 0 0', fontSize: '11px', color: '#94a3b8', lineHeight: '1.5' }}>{compareReconstruction.changeSummary}</p>
                      </div>
                    </div>
                  </>
                )}
              </div>
              <button style={{ width: '100%', background: 'linear-gradient(to right, #14b8a6, #22d3ee)', border: 'none', padding: '14px', borderRadius: '10px', color: '#050a0a', fontWeight: 'bold', fontSize: '12px', textTransform: 'uppercase', cursor: 'pointer' }}>Export Asset Package ($20)</button>
            </aside>
          </div>
        )}

      </div>
    </div>
  );
}