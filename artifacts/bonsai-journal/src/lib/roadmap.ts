import roadmapData from "@/data/roadmap.json";

export type RoadmapStage = {
  stage: number;
  stageValue: string;
  title: string;
  blurb: string;
  time: string;
  aim: string;
  steps: string[];
  mistakes: string[];
  ready: string;
  app: string[];
};

const stages = roadmapData.stages as RoadmapStage[];

export function getRoadmapStages(): RoadmapStage[] {
  return stages;
}

export function getRoadmapStage(stage: number): RoadmapStage | undefined {
  return stages.find((entry) => entry.stage === stage);
}

export function countTreesAtStage(
  trees: Array<{ stage?: string | null }>,
  stageValue: string,
): number {
  return trees.filter((tree) => tree.stage === stageValue).length;
}
