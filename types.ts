
export interface Character {
  id: string;
  name: string;
  description: string;
  appearance: string;
  referenceImage?: string; // base64
}

export type AspectRatio = "1:1" | "3:4" | "4:3" | "9:16" | "16:9";

export interface Scene {
  id: string;
  title: string;
  action: string;
  dialogue: string;
  image?: string; // base64
  videoUrl?: string;
  audioBlob?: string; // base64 encoded audio
  isGenerating?: boolean;
  statusMessage?: string;
}

export enum AppStep {
  CHARACTER = 'character',
  STORYBOARD = 'storyboard',
  PRODUCTION = 'production',
  FINALIZE = 'finalize'
}
