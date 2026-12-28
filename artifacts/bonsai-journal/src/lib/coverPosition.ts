export interface CoverPosition {
  x: number;
  y: number;
  zoom: number;
  frame?: "portrait" | "landscape";
  fit?: boolean;
}

export const DEFAULT_COVER_POSITION: CoverPosition = {
  x: 50,
  y: 50,
  zoom: 1,
};

export function resetCoverPosition(position?: CoverPosition | null): CoverPosition {
  return {
    ...DEFAULT_COVER_POSITION,
    ...(position?.frame ? { frame: position.frame } : {}),
    ...(position?.fit !== undefined ? { fit: position.fit } : {}),
  };
}

export function coverPositionStorageKey(treeId: string) {
  return `bonsai-cover-${treeId}`;
}