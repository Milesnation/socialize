export interface StoryGradientOption {
  id: string;
  label: string;
  className: string;
}

export const STORY_GRADIENTS: StoryGradientOption[] = [
  {
    id: "ocean",
    label: "Ocean",
    className: "bg-gradient-to-br from-sky-500 via-blue-600 to-indigo-800",
  },
  {
    id: "sunset",
    label: "Sunset",
    className: "bg-gradient-to-br from-amber-400 via-rose-500 to-purple-700",
  },
  {
    id: "midnight",
    label: "Midnight",
    className: "bg-gradient-to-br from-zinc-900 via-slate-900 to-sky-950",
  },
  {
    id: "emerald",
    label: "Emerald",
    className: "bg-gradient-to-br from-emerald-400 via-teal-600 to-cyan-900",
  },
  {
    id: "berry",
    label: "Berry",
    className: "bg-gradient-to-br from-fuchsia-500 via-purple-600 to-indigo-900",
  },
  {
    id: "ember",
    label: "Ember",
    className: "bg-gradient-to-br from-orange-500 via-red-600 to-rose-900",
  },
];

export function getStoryGradientClass(id: string | null | undefined): string {
  return (
    STORY_GRADIENTS.find((g) => g.id === id)?.className ??
    STORY_GRADIENTS[0].className
  );
}
