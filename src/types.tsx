export interface Lesson {
    id: string;
    title: string;
    category: string;
    specimenId: string;
    thumbnailUrl: string;
    duration: string;
    difficulty: "Baseline" | "Intermediate" | "Advanced Review";
  }
  
  export interface Reconstruction {
    id: string;
    year: number;
    title: string;
    fileName: string;
    modelScale: [number, number, number];
    modelPosition: [number, number, number];
    sliceX: [number, number];
    paperTitle: string;
    changeSummary: string;
  }
  
  export interface Taxon {
    id: string;
    scientificName: string;
    commonName: string;
    clade: string;
    formation: string;
    age: string;
    coordinates: { lat: number; lng: number };
    reconstructions: Reconstruction[];
  }