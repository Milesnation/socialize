export interface CropAspectPreset {
  id: string;
  label: string;
  /** Width / Height ratio. Omit or null for "Original" image aspect ratio. */
  ratio: number | null;
}

export const POST_ASPECT_PRESETS: CropAspectPreset[] = [
  { id: "original", label: "Original", ratio: null },
  { id: "1:1", label: "1:1", ratio: 1 },
  { id: "4:5", label: "4:5", ratio: 4 / 5 },
  { id: "16:9", label: "16:9", ratio: 16 / 9 },
];

export const STORY_ASPECT_PRESETS: CropAspectPreset[] = [
  { id: "9:16", label: "9:16 Story", ratio: 9 / 16 },
  { id: "4:5", label: "4:5", ratio: 4 / 5 },
  { id: "1:1", label: "1:1", ratio: 1 },
];

export const AVATAR_ASPECT_PRESETS: CropAspectPreset[] = [
  { id: "1:1", label: "1:1", ratio: 1 },
];

export const BANNER_ASPECT_PRESETS: CropAspectPreset[] = [
  { id: "3:1", label: "3:1 Cover", ratio: 3 },
];
